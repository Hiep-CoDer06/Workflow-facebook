import { redirect } from 'next/navigation';
export default async function SettingsPage({ params }) { const { pipelineId } = await params; redirect(`/content/facebook/${pipelineId}?step=2`); }
