import { redirect } from 'next/navigation';
export default async function MediaPage({ params }) { const { pipelineId } = await params; redirect(`/content/facebook/${pipelineId}?step=3`); }
