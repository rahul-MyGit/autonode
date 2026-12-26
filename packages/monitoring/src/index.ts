import { Histogram, register } from "prom-client";
import { BasicTracerProvider, BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";

export function monitoring(service: string) {
    const url = process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT;
    const provider = new BasicTracerProvider({
        resource: resourceFromAttributes({ "service.name": service }),
        spanProcessors: url ? [new BatchSpanProcessor(new OTLPTraceExporter({ url }))] : []
    });
    const tracer = provider.getTracer(service);
    const duration = new Histogram({
        name: "autonode_duration_seconds",
        help: "Elapsed seconds by operation and result",
        labelNames: ["operation", "status"]
    });

    function start(operation: string, id: string) {
        const span = tracer.startSpan(operation, { attributes: { id } });
        const stop = duration.startTimer();
        return (status: string) => {
            const seconds = stop({ operation, status });
            span.setAttribute("status", status);
            span.end();
            const line = JSON.stringify({ service, operation, id, status, seconds });
            console.log(line);
            if (!process.env.LOKI_URL) return;
            const values = [[Date.now() + "000000", line]];
            void fetch(process.env.LOKI_URL + "/loki/api/v1/push", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ streams: [{ stream: { service }, values }] }),
                signal: AbortSignal.timeout(3000)
            }).catch(() => console.warn("Log delivery failed"));
        };
    }

    return { start, register };
}
