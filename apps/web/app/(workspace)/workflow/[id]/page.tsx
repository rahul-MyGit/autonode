import { Editor } from "../../editor";

export default async function EditWorkflow({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <Editor workflowId={Number(id)} />;
}
