export const normalizeSearchText = (text: string): string => {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
};

export const extractYouTubeId = (url: string): string => {
  if (!url) return '';
  const clean = url.trim();
  try {
    const parsed = new URL(clean.startsWith('http') ? clean : `https://${clean}`);
    const v = parsed.searchParams.get('v');
    if (v && v.length === 11) return v;
  } catch {
    // ignore URL parse error
  }
  const regExp = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+&v=))([\w-]{11})/i;
  const match = clean.match(regExp);
  if (match && match[1]) return match[1];
  if (clean.includes('youtube') || clean.includes('youtu.be')) {
    const generalMatch = clean.match(/([\w-]{11})/);
    if (generalMatch && generalMatch[1]) return generalMatch[1];
  }
  return '';
};

export const extractVimeoId = (url: string): string => {
  const match =
    url.match(/vimeo(?:\.com|\.com\/manage\/videos|\.com\/channels\/[^\/]+|\.com\/groups\/[^\/]+\/videos)?\/(\d+)/i) ||
    url.match(/player\.vimeo\.com\/video\/(\d+)/i) ||
    url.match(/vimeo\.com\/(\d+)/i);
  return match && match[1] ? match[1] : '';
};

export const isGoogleDriveUrl = (url: string): boolean => {
  if (!url) return false;
  const lower = url.trim().toLowerCase();
  return (
    lower.includes('drive.google.com') ||
    lower.includes('drive.usercontent.google.com') ||
    lower.includes('docs.google.com/file/')
  );
};

export const extractGoogleDriveId = (url: string): string | null => {
  if (!url) return null;
  const match1 = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match1 && match1[1]) return match1[1];
  const match2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match2 && match2[1]) return match2[1];
  const match3 = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match3 && match3[1]) return match3[1];
  return null;
};

export const isDirectVideo = (url: string): boolean => {
  if (!url) return false;
  const lower = url.trim().toLowerCase();

  if (
    lower.includes('/api/stream-drive') ||
    lower.includes('drive.usercontent.google.com') ||
    lower.startsWith('/uploads/') ||
    lower.includes('/uploads/')
  ) {
    return true;
  }

  if (
    lower.includes('youtube.com') ||
    lower.includes('youtu.be') ||
    lower.includes('vimeo.com') ||
    lower.includes('loom.com') ||
    lower.includes('drive.google.com') ||
    lower.includes('sharepoint.com') ||
    lower.includes('onedrive.live.com') ||
    lower.includes('1drv.ms') ||
    lower.includes('dailymotion.com') ||
    lower.includes('streamable.com') ||
    lower.includes('wistia.net') ||
    lower.includes('vidyard.com')
  ) {
    return false;
  }

  return (
    lower.startsWith('blob:') ||
    lower.startsWith('data:') ||
    lower.startsWith('/uploads/') ||
    lower.includes('/uploads/') ||
    lower.startsWith('local-file-') ||
    lower.includes('.mp4') ||
    lower.includes('.webm') ||
    lower.includes('.ogg') ||
    lower.includes('.mov') ||
    lower.includes('.m3u8') ||
    lower.includes('.m4v') ||
    lower.includes('supabase.co') ||
    lower.includes('firebasestorage.googleapis.com') ||
    lower.includes('dropbox.com') ||
    lower.includes('raw=1') ||
    lower.includes('s3.amazonaws.com') ||
    lower.includes('cloudinary.com') ||
    lower.includes('b-cdn.net') ||
    lower.includes('blob.core.windows.net')
  );
};

export const getUrlType = (url: string): string => {
  if (!url) return 'Vazia';
  const parsed = url.toLowerCase();
  if (parsed.includes('youtube.com') || parsed.includes('youtu.be')) return 'YouTube';
  if (parsed.includes('vimeo.com')) return 'Vimeo';
  if (parsed.includes('loom.com')) return 'Loom';
  if (parsed.includes('streamable.com')) return 'Streamable';
  if (parsed.includes('dailymotion.com')) return 'DailyMotion';
  if (parsed.includes('wistia.net') || parsed.includes('wistia.com')) return 'Wistia';
  if (parsed.includes('vidyard.com')) return 'Vidyard';
  if (parsed.includes('sharepoint.com')) return 'SharePoint';
  if (parsed.includes('onedrive.live.com') || parsed.includes('1drv.ms')) return 'OneDrive';
  if (parsed.includes('drive.google.com')) return 'Google Drive';
  if (parsed.includes('dropbox.com')) return 'Dropbox (MP4 Direto)';
  if (parsed.includes('supabase.co')) return 'Supabase Storage';
  if (parsed.includes('firebasestorage.googleapis.com')) return 'Firebase Storage';
  if (parsed.startsWith('/uploads/') || parsed.includes('/uploads/')) return 'Arquivo no Servidor (MP4)';
  if (parsed.startsWith('blob:') || isDirectVideo(url)) return 'Vídeo Direto / MP4 (HTML5)';
  return 'Servidor de Mídia / Web';
};

export const getEmbedUrl = (url: string): string => {
  if (!url) return '';
  let parsedUrl = url.trim();

  const iframeMatch = parsedUrl.match(/src=["']([^"']+)["']/i);
  if (iframeMatch && iframeMatch[1]) {
    parsedUrl = iframeMatch[1].trim().replace(/&amp;/g, '&');
  }

  if (parsedUrl.includes('youtube.com') || parsedUrl.includes('youtu.be')) {
    const videoId = extractYouTubeId(parsedUrl);
    if (videoId) {
      let embed = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1&enablejsapi=1`;
      const timeMatch = parsedUrl.match(/[?&]t=(\d+)s?/);
      if (timeMatch && timeMatch[1]) {
        embed += `&start=${timeMatch[1]}`;
      }
      return embed;
    }
    return parsedUrl;
  }

  if (parsedUrl.includes('vimeo.com')) {
    const vimeoId = extractVimeoId(parsedUrl);
    if (vimeoId) {
      return `https://player.vimeo.com/video/${vimeoId}?autoplay=1&api=1`;
    }
    return parsedUrl;
  }

  if (parsedUrl.includes('loom.com')) {
    const loomMatch = parsedUrl.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9_-]+)/);
    if (loomMatch && loomMatch[1]) {
      return `https://www.loom.com/embed/${loomMatch[1]}?autoplay=1`;
    }
    if (parsedUrl.includes('/share/')) {
      return parsedUrl.replace('/share/', '/embed/');
    }
    return parsedUrl;
  }

  if (parsedUrl.includes('streamable.com')) {
    const code = parsedUrl.split('streamable.com/')[1]?.split('?')[0];
    if (code && !code.startsWith('e/')) {
      return `https://streamable.com/e/${code}`;
    }
    return parsedUrl;
  }

  if (parsedUrl.includes('dailymotion.com')) {
    const code = parsedUrl.split('/video/')[1]?.split('?')[0];
    if (code) {
      return `https://www.dailymotion.com/embed/video/${code}`;
    }
    return parsedUrl;
  }

  if (isGoogleDriveUrl(parsedUrl)) {
    const fileId = extractGoogleDriveId(parsedUrl);
    if (fileId) {
      return `https://drive.google.com/file/d/${fileId}/preview`;
    }
    return parsedUrl;
  }

  if (parsedUrl.includes('dropbox.com')) {
    let clean = parsedUrl.replace('www.dropbox.com', 'dl.dropboxusercontent.com');
    clean = clean.replace('dl=0', 'raw=1');
    if (!clean.includes('raw=1')) {
      clean += clean.includes('?') ? '&raw=1' : '?raw=1';
    }
    return clean;
  }

  if (parsedUrl.includes('sharepoint.com')) {
    if (parsedUrl.includes('Embed.aspx')) return parsedUrl;
    const sharepointMatch = parsedUrl.match(/(https:\/\/[^\/]+)\/:v:\/s\/([^\/]+)\/([^\/?]+)/);
    if (sharepointMatch) {
      const [, domain, site, id] = sharepointMatch;
      return `${domain}/sites/${site}/_layouts/15/Embed.aspx?UniqueId=${id}&action=embedview`;
    }
    const personalMatch = parsedUrl.match(/(https:\/\/[^\/]+)\/:v:\/g\/personal\/([^\/]+)\/([^\/?]+)/);
    if (personalMatch) {
      const [, domain, user, id] = personalMatch;
      return `${domain}/personal/${user}/_layouts/15/Embed.aspx?UniqueId=${id}&action=embedview`;
    }
    try {
      const urlObj = new URL(parsedUrl);
      urlObj.searchParams.set('action', 'embedview');
      return urlObj.toString();
    } catch {
      if (!parsedUrl.includes('action=embedview')) {
        parsedUrl += parsedUrl.includes('?') ? '&action=embedview' : '?action=embedview';
      }
      return parsedUrl;
    }
  }

  if (parsedUrl.includes('onedrive.live.com') || parsedUrl.includes('1drv.ms')) {
    if (parsedUrl.includes('embed') || parsedUrl.includes('Embed.aspx')) return parsedUrl;
    try {
      const urlObj = new URL(parsedUrl);
      const resid = urlObj.searchParams.get('resid') || urlObj.searchParams.get('id');
      const authkey = urlObj.searchParams.get('authkey');
      if (resid) {
        return `https://onedrive.live.com/embed?resid=${resid}${authkey ? `&authkey=${authkey}` : ''}&em=2`;
      }
      urlObj.searchParams.set('action', 'embedview');
      return urlObj.toString();
    } catch {
      if (!parsedUrl.includes('action=embedview')) {
        parsedUrl += parsedUrl.includes('?') ? '&action=embedview' : '?action=embedview';
      }
      return parsedUrl;
    }
  }

  if (parsedUrl.includes('wistia.com') || parsedUrl.includes('wistia.net')) {
    const wistiaMatch = parsedUrl.match(/(?:wistia\.com\/medias|wistia\.net\/embed\/iframe)\/([a-zA-Z0-9]+)/);
    if (wistiaMatch && wistiaMatch[1]) {
      return `https://fast.wistia.net/embed/iframe/${wistiaMatch[1]}`;
    }
  }

  if (parsedUrl.includes('vidyard.com')) {
    const vidyardMatch = parsedUrl.match(/(?:vidyard\.com\/watch|play\.vidyard\.com)\/([a-zA-Z0-9_-]+)/);
    if (vidyardMatch && vidyardMatch[1]) {
      return `https://play.vidyard.com/${vidyardMatch[1]}`;
    }
  }

  return parsedUrl;
};

export const getDirectStreamOrEmbedUrl = (url: string): string => {
  if (!url || url.trim() === '') return '';
  const trimmed = url.trim();
  if (trimmed.toLowerCase().endsWith('.pdf')) {
    return '';
  }
  if (isGoogleDriveUrl(trimmed)) {
    const driveId = extractGoogleDriveId(trimmed);
    if (driveId) {
      return `https://drive.google.com/file/d/${driveId}/preview`;
    }
  }
  return getEmbedUrl(trimmed);
};

export const getPdfEmbedUrl = (url: string): string => {
  if (!url) return '';
  let parsedUrl = url.trim();

  if (parsedUrl.includes('drive.google.com')) {
    if (parsedUrl.includes('/view')) {
      return parsedUrl.split('/view')[0] + '/preview';
    }
    if (parsedUrl.includes('/open?id=')) {
      const id = parsedUrl.split('/open?id=')[1]?.split('&')[0];
      if (id) return `https://drive.google.com/file/d/${id}/preview`;
    }
    if (!parsedUrl.endsWith('/preview') && parsedUrl.includes('/file/d/')) {
      const parts = parsedUrl.split('/file/d/');
      if (parts[1]) {
        const id = parts[1].split('/')[0];
        return `https://drive.google.com/file/d/${id}/preview`;
      }
    }
    return parsedUrl;
  }

  if (parsedUrl.includes('sharepoint.com') || parsedUrl.includes('onedrive.live.com')) {
    if (!parsedUrl.includes('action=embedview')) {
      parsedUrl += parsedUrl.includes('?') ? '&action=embedview' : '?action=embedview';
    }
    return parsedUrl;
  }

  return parsedUrl;
};

export const downloadFile = async (url: string, filename: string) => {
  if (!url) return;
  if (url.startsWith('blob:') || url.startsWith('data:')) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('CORS constraint or resource not accessible directly');
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  } catch {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
};
