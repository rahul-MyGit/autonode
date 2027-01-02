import { CustomError } from "@n8n/auth";
import { prepareRequest, actions, responseSchema, executionOrder, workflowSchema, type NodeData } from "@n8n/zod";

function nodeError(node: NodeData, message: string) {
    const label = node.data.label?.trim() || node.type;
    return new CustomError(400, label + " — " + message, { nodeId: node.id });
}

function validMapping(path: string, ancestors: NodeData[]) {
    const [id, property, ...rest] = path.split(".");
    const source = id === "previousNode" ? ancestors[0] : ancestors.find(item => item.id === id);
    if (!source || !property) return false;
    if (source.data.actionType === "EditFields") {
        return !rest.length && source.data.mappings?.some(item => item.key === property);
    }
    if (property === "fields") {
        return source.type === "formtrigger" && rest.length === 1 && source.data.fields?.some(f => f.key === rest[0]);
    }
    if (source.type === "webhooktrigger" && source.data.webhook) {
        const hook = source.data.webhook;
        if (["body", "webhookPayload", "query", "queryParams"].includes(property)) {
            const fields = property.startsWith("query") ? hook.query : hook.body;
            return !rest.length || (rest.length === 1 && fields.some(field => field.key === rest[0]));
        }
        if (property === "headers") return rest.length === 1 && ["contentType", "userAgent"].includes(rest[0]!);
        return !rest.length && ["method", "timestamp", "executionJobId", "triggeredBy", "nodeId"].includes(property);
    }
    if (source.type === "formtrigger") {
        return !rest.length && ["timestamp", "executionJobId", "triggeredBy", "nodeId"].includes(property);
    }
    if (source.data.actionType === "EchoNodeType") {
        return !rest.length && ["label", "message", "echoedAt"].includes(property);
    }
    return true;
}

function validateAction(node: NodeData, ancestors: NodeData[]) {
    const { actionType = "", parameters = {} } = node.data;
    const action = actions[actionType];
    if (!Object.hasOwn(actions, actionType) || !action) throw nodeError(node, "Choose an action");

    if (actionType === "EditFields") {
        if (!node.data.mappings?.length) throw nodeError(node, "Select a field");
        for (const item of node.data.mappings) {
            if (!validMapping(item.source, ancestors)) {
                const field = item.source.split(".").slice(1).join(".");
                throw nodeError(node, `Choose a new input for "${item.key}". "${field}" is no longer available.`);
            }
        }
    }
    const optional = ["query", "parseMode", "replyTo", "method", "body", "headers", "html", "text"];
    for (const key of action.fields) {
        if (!optional.includes(key) && !parameters[key]?.trim()) throw nodeError(node, "Enter " + key);
    }
    if (action.provider === "Resend" && !parameters.html && !parameters.text) {
        throw nodeError(node, "Enter an email body");
    }
    if (actionType === "HttpRequest") {
        try {
            prepareRequest(parameters, value => value);
        } catch {
            throw nodeError(node, "Check the HTTPS URL, method, timeout and JSON fields");
        }
    }
    if (actionType === "WebHookNodeType") {
        const url = URL.parse(parameters.url || "");
        if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password || parameters.headers?.trim()) {
            throw nodeError(node, "Use a fixed HTTP URL without credentials or custom headers");
        }
    }

    for (const [key, value] of Object.entries(parameters)) {
        if (!action.fields.includes(key)) throw nodeError(node, "Unknown action parameter");
        if (!["message", "prompt", "subject", "text", "html", "body", "query"].includes(key) && value.includes("{{")) {
            throw nodeError(node, "Keep " + key + " fixed");
        }
        if (value.replace(/{{[^{}]+}}/g, "").includes("{{")) {
            throw nodeError(node, "Incomplete mapping");
        }
        for (const match of value.matchAll(/{{([^{}]+)}}/g)) {
            if (!validMapping(match[1]!.trim(), ancestors)) {
                throw nodeError(node, "Replace " + match[0] + " in " + key + " with an available output");
            }
        }
    }
    return action.provider;
}

export function publishedSnapshot(input: unknown, preview = false) {
    const { name, active, nodes, edges } = workflowSchema.parse(input);
    if ((!active && !preview) || !name.trim()) throw new CustomError(400, "Save an active workflow first");
    try {
        executionOrder(nodes, edges);
    } catch (error) {
        throw new CustomError(400, (error as Error).message);
    }

    const triggers = nodes.filter(node => node.type === "formtrigger" || (node.type === "webhooktrigger" && node.data.webhook));
    if (!triggers.length) throw new CustomError(400, "Add a form or webhook");
    const credentials: { nodeId: string; id: string; application: string }[] = [];
    const byId = new Map(nodes.map(node => [node.id, node]));
    const parents = new Map<string, NodeData>();
    for (const { source, target } of edges) {
        if (parents.has(target)) throw nodeError(byId.get(target)!, "Keep only one incoming connection");
        parents.set(target, byId.get(source)!);
    }

    const responders = new Set<string>();
    const steps = nodes.map(node => {
        const { id, type, position, data } = node;
        const { label, credentialId, actionType, fields, thankYou, parameters, cronExpression } = data;
        if (!id || id === "previousNode" || !label.trim()) throw nodeError(node, "Name each step");
        const ancestors: NodeData[] = [];
        for (let parent = parents.get(id); parent; parent = parents.get(parent.id)) ancestors.push(parent);
        if ((type === "action") !== !!ancestors.length) throw nodeError(node, "Connect actions after triggers");
        if (triggers.some(trigger => trigger.id === id) && !edges.some(edge => edge.source === id)) throw nodeError(node, "Connect the trigger to an action");
        if (type === "webhooktrigger" && data.webhook) {
            const webhook = data.webhook;
            if (webhook.auth !== "public") {
                if (!credentialId) throw nodeError(node, "Choose a webhook secret");
                credentials.push({ nodeId: id, id: credentialId, application: "Webhook" });
            }
            return { id, type, position, data: { label, webhook, credentialId } };
        }
        if (type === "formtrigger") return { id, type, position, data: { label, fields, thankYou } };
        if (!["manualtrigger", "emailtrigger", "scheduletrigger", "webhooktrigger", "action"].includes(type)) {
            throw nodeError(node, "Unknown step");
        }

        let triggerId: string | undefined;
        if (actionType === "RespondNodeType") {
            const root = ancestors.at(-1);
            if (type !== "action" || root?.type !== "webhooktrigger" || !root.data.webhook ||
                responders.has(root.id) || edges.some(edge => edge.source === id)) {
                throw nodeError(node, "Use one final response per webhook");
            }
            const response = responseSchema.safeParse(parameters);
            if (!response.success) throw nodeError(node, response.error.issues[0]!.message);
            triggerId = root.id;
            responders.add(root.id);
        }

        const application = type === "action" ? validateAction(node, ancestors)
            : type === "emailtrigger" ? "Gmail" : undefined;
        if (application) {
            if (!credentialId) throw nodeError(node, "Choose a " + application + " credential");
            credentials.push({ nodeId: id, id: credentialId, application });
        }
        return { id, type, position, data: {
            label, cronExpression, actionType, triggerId, mappings: data.mappings, credentialId: application ? credentialId : undefined,
            parameters: type === "action" ? parameters : undefined
        } };
    });
    return { snapshot: { name, active, nodes: steps, edges }, triggers, credentials };
}
