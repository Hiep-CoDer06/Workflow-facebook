import { redirect } from 'next/navigation';
export default async function ScriptPage({ params }) { const { pipelineId } = await params; redirect(`/content/facebook/${pipelineId}?step=1`); }
