import { mappings } from "./mapping.js";
import { webhookSchema } from "./webhook.js";
import { formFields } from "./form.js";
import { z } from "zod";

export const PositionSchema = z.object({
    x: z.number(),
    y: z.number()
});

export const NodeDataSchema = z.object({
    label: z.string(),
    webhook: webhookSchema.optional(),
    fields: formFields.optional(),
    thankYou: z.string().trim().max(300).optional(),
    mappings: mappings.optional(),
    actionType: z.string().optional(),
    application: z.string().optional(),
    credentialId: z.string().optional(),
    description: z.string().nullish(),
    triggerId: z.string().optional(),
    triggerType: z.string().optional(),
    metadata: z.any().optional(),
    name: z.string().optional(),
    type: z.string().optional(),
    parameters: z.record(z.string(), z.string()).optional(),
    actionDefination: z.any().optional(),
    cronExpression: z.string().optional(),
    scheduleName: z.string().optional(),
    configured: z.boolean().optional(),
    autoOpen: z.boolean().optional(),
});

export const MeasuredSchema = z.object({
    width: z.number(),
    height: z.number()
});

export const INodeSchema = z.object({
    id: z.string(),
    type: z.string(),
    position: PositionSchema,
    workflowId: z.string().optional(),
    data: NodeDataSchema,
    measured: MeasuredSchema.optional(),
    selected: z.boolean().optional(),
    dragging: z.boolean().optional()
  }).refine(node => node.type !== "formtrigger" || !!node.data.fields, "Form needs fields");

export const IEdgeSchema = z.object({
    workflowId: z.string().optional(),
    id: z.string(),
    source: z.string(),
    target: z.string(),
    animated: z.boolean()
  });

export const workflowSchema = z.object({
    name: z.string().min(1),
    description: z.string().nullish(),
    active: z.boolean(),
    tags: z.array(z.string()).optional(),
    nodes: z.array(INodeSchema),
    edges: z.array(IEdgeSchema),
});
