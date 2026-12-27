import { PublicForm } from "../public-form";

export const metadata = { title: "Form · Autonode", robots: { index: false }, referrer: "no-referrer" };

export default async function FormPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    return <PublicForm key={token} token={token} />;
}
