import assert from "node:assert/strict";

const url = "http://127.0.0.1:" + process.env.PORT + "/api/v1/f/" + crypto.randomUUID();
function post(text: string) {
    return fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
    });
}

assert.equal((await post("a".repeat(65536))).status, 413);
for (let i = 0; i < 31; i++) {
    if ((await post("test")).status === 429) break;
}
assert.equal((await post("test")).status, 429);
console.log("Form limits passed");
