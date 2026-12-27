import { CustomError } from "@n8n/auth";
import { actions, executionOrder, workflowSchema, type NodeData } from "@n8n/zod";

function validMapping(path: string, ancestors: NodeData[]) {
    const [id, property, ...rest] = path.split(".");
    const source = id === "previousNode" ? ancestors[0] : ancestors.find(item => item.id === id);
    if (!source || !property) return false;
    if (property === "fields") {
        return source.type === "formtrigger" && rest.length === 1 && source.data.fields?.some(f => f.key === rest[0]);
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
    if (!Object.hasOwn(actions, actionType) || !action) throw new CustomError(400, "Choose an action");

    const optional = ["parseMode", "replyTo", "method", "body", "headers", "html", "text"];
    for (const key of action.fields) {
        if (!optional.includes(key) && !parameters[key]?.trim()) throw new CustomError(400, "Enter " + key);
    }
    if (action.provider === "Resend" && !parameters.html && !parameters.text) {
        throw new CustomError(400, "Enter an email body");
    }
    if (actionType === "WebHookNodeType") {
        const url = URL.parse(parameters.url || "");
        if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password || parameters.headers?.trim()) {
            throw new CustomError(400, "Use a fixed HTTP URL without credentials or custom headers");
        }
    }

    for (const [key, value] of Object.entries(parameters)) {
        if (!action.fields.includes(key)) throw new CustomError(400, "Unknown action parameter");
        if (!["message", "prompt", "subject", "text", "html", "body"].includes(key) && value.includes("{{")) {
            throw new CustomError(400, "Keep " + key + " fixed");
        }
        if (value.replace(/{{[^{}]+}}/g, "").includes("{{")) {
            throw new CustomError(400, "Incomplete mapping");
        }
        for (const match of value.matchAll(/{{([^{}]+)}}/g)) {
            if (!validMapping(match[1]!.trim(), ancestors)) {
                throw new CustomError(400, "Invalid mapping " + match[0]);
            }
        }
    }
    return action.provider;
}

export function publishedSnapshot(input: unknown) {
    const { name, active, nodes, edges } = workflowSchema.parse(input);
    if (!active || !name.trim()) throw new CustomError(400, "Save an active workflow first");
    try {
        executionOrder(nodes, edges);
    } catch (error) {
        throw new CustomError(400, (error as Error).message);
    }

    const forms = nodes.filter(node => node.type === "formtrigger");
    if (!forms.length) throw new CustomError(400, "Add a form");
    const credentials: { id: string; application: string }[] = [];
    const parents = new Map(edges.map(edge => [edge.target, nodes.find(node => node.id === edge.source)!]));
    if (parents.size !== edges.length) throw new CustomError(400, "Connect one input per action");

    const steps = nodes.map(({ id, type, position, data }) => {
        const { label, credentialId, actionType, fields, thankYou, parameters, cronExpression } = data;
        if (!id || id === "previousNode" || !label.trim()) throw new CustomError(400, "Name each step");
        const ancestors: NodeData[] = [];
        for (let parent = parents.get(id); parent; parent = parents.get(parent.id)) ancestors.push(parent);
        if ((type === "action") !== !!ancestors.length) throw new CustomError(400, "Connect actions after triggers");
        if (type === "formtrigger" && !edges.some(edge => edge.source === id)) throw new CustomError(400, "Connect the form to an action");
        if (type === "formtrigger") return { id, type, position, data: { label, fields, thankYou } };
        if (!["manualtrigger", "emailtrigger", "scheduletrigger", "webhooktrigger", "action"].includes(type)) {
            throw new CustomError(400, "Unknown step");
        }

        const application = type === "action" ? validateAction({ id, type, position, data }, ancestors)
            : type === "emailtrigger" ? "Gmail" : undefined;
        if (application) {
            if (!credentialId) throw new CustomError(400, "Choose a " + application + " credential");
            credentials.push({ id: credentialId, application });
        }
        return { id, type, position, data: {
            label, cronExpression, actionType, credentialId: application ? credentialId : undefined,
            parameters: type === "action" ? parameters : undefined
        } };
    });
    return { snapshot: { name, active, nodes: steps, edges }, forms, credentials };
}
