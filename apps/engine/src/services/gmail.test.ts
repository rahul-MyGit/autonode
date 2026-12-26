import { expect, spyOn, test } from "bun:test";
import { inbox } from "./gmail";

test("Gmail reads nested plain text and reports revoked access", async () => {
    const mock = spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(Response.json({ access_token: "test" }))
        .mockResolvedValueOnce(Response.json({ messages: [{ id: "123" }] }))
        .mockResolvedValueOnce(Response.json({ payload: { parts: [
            { mimeType: "text/plain", body: { data: "aGVsbG8" } }
        ] } }))
        .mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect((await inbox("mock"))[0]?.content).toBe("hello");
    await expect(inbox("mock")).rejects.toThrow("401");
    mock.mockRestore();
});
