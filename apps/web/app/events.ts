import { useEffect, useRef } from "react";
import { base } from "./api";

export type RunEvent = {
    workflowId: number; executionId: string; status: string; nodeId?: string; timestamp: string;
};

export function useEvents(onEvent: (event?: RunEvent) => void) {
    const notify = useRef(onEvent);
    useEffect(() => { notify.current = onEvent; }, [onEvent]);
    useEffect(() => {
        let closed = false;
        let socket: WebSocket;
        let timer: number;

        function connect() {
            const url = new URL("/events", base || location.origin);
            url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
            socket = new WebSocket(url);
            socket.onopen = () => notify.current();
            socket.onmessage = event => notify.current(JSON.parse(event.data));
            socket.onclose = () => {
                if (!closed) timer = window.setTimeout(connect, 3000);
            };
        }
        connect();
        return () => {
            closed = true;
            clearTimeout(timer);
            socket.close();
        };
    }, []);
}
