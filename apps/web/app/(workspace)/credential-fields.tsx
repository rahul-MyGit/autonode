export function CredentialFields({ provider, fields }: { provider: string; fields: string[] }) {
    return <>
        {provider === "Webhook" && <p>Use a random secret of 16 to 256 characters.</p>}
        {provider === "HTTP" && <>
            <label>HTTPS origin<input type="url" name="origin" placeholder="https://api.example.com" required /></label>
            <label>Header name<input name="header" defaultValue="Authorization" required /></label>
            <p>Authorization adds Bearer. For an API key, use the provider’s header name, such as X-API-Key.</p>
        </>}
        {fields.map(field => <label key={field}>{field}
            <input name={field} type="password" autoComplete="new-password" required />
        </label>)}
    </>;
}
