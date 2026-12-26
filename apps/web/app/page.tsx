import Link from "next/link";
import { ArrowRight, Check, Mail, Sparkles, Zap } from "lucide-react";
import { Brand } from "./brand";

export default function Landing() {
    return <main className="landing">
        <nav className="row"><Brand /><Link href="/signin">Sign in →</Link></nav>
        <section className="hero">
            <div>
                <small>WORKFLOW AUTOMATION</small>
                <h1>Connect your tools.<br />Skip the busywork.</h1>
                <p>Start with a trigger, connect your apps and follow each run from start to finish.</p>
                <Link className="primary" href="/signup">Create an account <ArrowRight size={17} /></Link>
            </div>
            <div className="preview dots">
                <div><Zap />New webhook <Check /></div>
                <div><Sparkles />Summarize with AI <Check /></div>
                <div><Mail />Email the team <Check /></div>
            </div>
        </section>
    </main>;
}
