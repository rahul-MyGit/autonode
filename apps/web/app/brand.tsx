import Link from "next/link";
import { Workflow } from "lucide-react";

export function Brand() {
    return <Link href="/" className="brand"><Workflow size={25} />Autonode</Link>;
}
