import { redirect } from 'next/navigation';
export default async function ReviewPage({ params }) { const { pipelineId } = await params; redirect(`/content/facebook/${pipelineId}?step=4`); }
