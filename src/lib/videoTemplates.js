export const VIDEO_TEMPLATES = [
  { id: 'tiktok-short', name: 'TikTok Short', category: 'Short-form', ratio: '9:16', duration: 30, visualStyle: 'fast-cut creator', captionPosition: 'center', captionColor: '#ffffff', watermark: true, musicMood: 'trending, energetic' },
  { id: 'youtube-short', name: 'YouTube Shorts', category: 'Short-form', ratio: '9:16', duration: 45, visualStyle: 'clean storytelling', captionPosition: 'bottom', captionColor: '#ffffff', watermark: true, musicMood: 'light, modern' },
  { id: 'facebook-reels', name: 'Facebook Reels', category: 'Short-form', ratio: '9:16', duration: 45, visualStyle: 'friendly social', captionPosition: 'bottom', captionColor: '#f6c453', watermark: true, musicMood: 'warm, upbeat' },
  { id: 'product-ad', name: 'Quảng cáo sản phẩm', category: 'Commerce', ratio: '9:16', duration: 30, visualStyle: 'product beauty shot', captionPosition: 'top', captionColor: '#ffffff', watermark: false, musicMood: 'confident, clean' },
  { id: 'education', name: 'Video giáo dục', category: 'Education', ratio: '9:16', duration: 60, visualStyle: 'clear explainer', captionPosition: 'bottom', captionColor: '#ffffff', watermark: true, musicMood: 'minimal, calm' },
  { id: 'news', name: 'Video tin tức', category: 'News', ratio: '16:9', duration: 60, visualStyle: 'news desk', captionPosition: 'bottom', captionColor: '#ffffff', watermark: true, musicMood: 'neutral, factual' },
  { id: 'podcast', name: 'Video podcast', category: 'Podcast', ratio: '9:16', duration: 60, visualStyle: 'speaker focus', captionPosition: 'center', captionColor: '#ffffff', watermark: true, musicMood: 'low, atmospheric' },
  { id: 'real-estate', name: 'Video bất động sản', category: 'Real estate', ratio: '16:9', duration: 45, visualStyle: 'cinematic property tour', captionPosition: 'bottom', captionColor: '#f6c453', watermark: true, musicMood: 'premium, cinematic' },
  { id: 'corporate', name: 'Giới thiệu doanh nghiệp', category: 'Corporate', ratio: '16:9', duration: 90, visualStyle: 'premium brand film', captionPosition: 'bottom', captionColor: '#ffffff', watermark: false, musicMood: 'inspiring, polished' },
  { id: 'livestream-sales', name: 'Bán hàng livestream', category: 'Commerce', ratio: '9:16', duration: 45, visualStyle: 'live commerce', captionPosition: 'top', captionColor: '#f6c453', watermark: true, musicMood: 'energetic, direct' },
];

export function getVideoTemplate(id) {
  return VIDEO_TEMPLATES.find(template => template.id === id) || VIDEO_TEMPLATES[0];
}
