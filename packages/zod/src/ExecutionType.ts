export type NodeData = {
    id: string;
    type: string;
    position: { x: number; y: number };
    data: {
      label?: string;
      triggerId?: string;
      triggerType?: string;
      description?: string | null;

      name?: string;
      application?: string;
      actionType?: string;
      credentialId?: string;
      parameters?: Record<string, string>;
      cronExpression?: string;
      metadata?: Record<string, any>;
    };
};

export type EdgeData = {
    id: string;
    source: string;
    target: string;
    animated?: boolean;
};

export type WorkflowDefinition = {
    id: number;
    name: string;
    active: boolean;
    nodes: NodeData[];
    edges: EdgeData[];
};

type TriggerData = {
    nodeId?: string;
    webhookPayload?: Record<string, unknown>;
    queryParams?: Record<string, unknown>;
    headers?: Record<string, unknown>;
    method?: string;
    ip?: string;
    emailData?: Record<string, unknown>;
}
export type WorkflowExecutionData = {
    executionJobId: string;
    userId: number;
    triggerBy: "manual" | "api" | "schedule" | "webhook" | "email";
    maxRetries?: number;
    timeout?: number;
    triggerData?: TriggerData;
    workflow: WorkflowDefinition;
};
