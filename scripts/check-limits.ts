import assert from "node:assert/strict";

const url = "http://127.0.0.1:" + process.env.PORT + "/api/v1/f/" + crypto.randomUUID();
const prefix = crypto.randomUUID().slice(0, 4);
async function post(client: number, text = "test") {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "2001:db8:" + prefix + "::" + client },
        body: JSON.stringify({ text })
    });
    return response.status;
}

assert.equal(await post(1, "a".repeat(65536)), 413);
// Invalid payloads exercise both limits without creating runs.
for (let client = 1; client <= 4; client++) {
    for (let i = 0; i < 30; i++) assert.equal(await post(client), 400);
    assert.equal(await post(client), 429);
}
assert.equal(await post(5), 429);
console.log("Form limits passed");
