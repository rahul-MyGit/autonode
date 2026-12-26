import { startEvents } from "./service/events";
import express, { urlencoded} from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { AnlyticsIdMiddleware, metrics } from "./middleware/anlytics.middlware";
import v1Routes from "./routes";
import { errorHandlerMiddleware } from "./middleware/error.middleware";
import  CONFIG from "@n8n/config";

const app = express();
app.use(cors({ origin: CONFIG.WEB_URL, credentials: true }));
app.use(express.json());


app.use(cookieParser());
app.use(urlencoded({ extended: true }));
app.get("/metrics", async (req, res) => {
    res.type(metrics.register.contentType).send(await metrics.register.metrics());
});
app.get("/health", (req, res) => res.json({ ok: true }));
app.use(AnlyticsIdMiddleware);


app.get("/", (req,res) => {
    res.send("Hello World");
});

app.use("/api/v1" , v1Routes)

app.use(errorHandlerMiddleware);


const server = app.listen(CONFIG.PORT, () => {
    console.log(`Server is running on port ${CONFIG.PORT}`);
})
await startEvents(server);
