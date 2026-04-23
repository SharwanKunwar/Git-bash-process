const STORAGE_KEY = 'shortconcept-state-v1';

const state = {
  sourceType: null,
  sourceValue: null,
  totalDuration: 0,
  segments: [],
  activeSegmentIndex: null,
  completed: {},
  playbackRate: 1,
  resumeSeconds: 0,
};

const dom = {
  youtubeUrl: document.getElementById('youtubeUrl'),
  loadYoutube: document.getElementById('loadYoutube'),
  videoUpload: document.getElementById('videoUpload'),
  generateSegments: document.getElementById('generateSegments'),
  customMinutes: document.getElementById('customMinutes'),
  playlist: document.getElementById('playlist'),
  segmentMeta: document.getElementById('segmentMeta'),
  videoContainer: document.getElementById('videoContainer'),
  sourceLabel: document.getElementById('sourceLabel'),
  durationLabel: document.getElementById('durationLabel'),
  currentSegmentLabel: document.getElementById('currentSegmentLabel'),
  speedControl: document.getElementById('speedControl'),
};

let htmlVideo = null;
let ytPlayer = null;
let ytReady = false;
let endWatcher = null;

window.onYouTubeIframeAPIReady = () => {
  ytReady = true;
};

const getSelectedInterval = () => {
  const custom = Number(dom.customMinutes.value);
  if (custom > 0) return custom * 60;
  const checked = document.querySelector('input[name="interval"]:checked');
  return Number(checked?.value || 600);
};

const formatTime = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

const extractYouTubeId = (url) => {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) return parsed.pathname.slice(1);
    if (parsed.searchParams.get('v')) return parsed.searchParams.get('v');
    if (parsed.pathname.startsWith('/shorts/')) return parsed.pathname.split('/shorts/')[1];
  } catch (_e) {
    return null;
  }
  return null;
};

const splitSegments = (duration, interval) => {
  const list = [];
  for (let start = 0; start < duration; start += interval) {
    list.push({ start, end: Math.min(start + interval, duration) });
  }
  return list;
};

const persist = () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
};

const markCompleted = (index) => {
  if (index == null) return;
  state.completed[index] = true;
  persist();
  renderPlaylist();
};

const loadSaved = () => {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    Object.assign(state, saved);
    if (state.playbackRate) dom.speedControl.value = String(state.playbackRate);
  } catch (_e) {
    localStorage.removeItem(STORAGE_KEY);
  }
};

const setDurationLabel = () => {
  dom.durationLabel.textContent = `Duration: ${formatTime(state.totalDuration)}`;
};

const renderPlaylist = () => {
  dom.playlist.innerHTML = '';
  if (!state.segments.length) {
    dom.segmentMeta.textContent = 'No playlist yet';
    return;
  }

  dom.segmentMeta.textContent = `${state.segments.length} segments • ${formatTime(getSelectedInterval())} interval`;

  state.segments.forEach((segment, idx) => {
    const li = document.createElement('li');
    li.className = 'playlist-item';
    if (idx === state.activeSegmentIndex) li.classList.add('active');
    if (state.completed[idx]) li.classList.add('completed');
    li.dataset.index = idx;
    li.innerHTML = `
      <span class="item-title">Part ${idx + 1}</span>
      <span class="item-time">${formatTime(segment.start)} - ${formatTime(segment.end)}</span>
    `;
    li.addEventListener('click', () => playSegment(idx));
    dom.playlist.appendChild(li);
  });
};

const updateCurrentSegmentLabel = () => {
  if (state.activeSegmentIndex == null) {
    dom.currentSegmentLabel.textContent = 'Current segment: none';
    return;
  }
  const segment = state.segments[state.activeSegmentIndex];
  dom.currentSegmentLabel.textContent = `Current segment: Part ${state.activeSegmentIndex + 1} (${formatTime(segment.start)} - ${formatTime(segment.end)})`;
};

const clearVideo = () => {
  if (endWatcher) clearInterval(endWatcher);
  endWatcher = null;
  dom.videoContainer.innerHTML = '<div class="placeholder">Load a YouTube URL or upload a video file to begin.</div>';
  htmlVideo = null;
  ytPlayer = null;
};

const watchSegmentEnd = () => {
  if (endWatcher) clearInterval(endWatcher);
  endWatcher = setInterval(() => {
    if (state.activeSegmentIndex == null) return;
    const seg = state.segments[state.activeSegmentIndex];
    const current = getCurrentTime();
    state.resumeSeconds = current;
    persist();

    if (current >= seg.end - 0.2) {
      pausePlayback();
      markCompleted(state.activeSegmentIndex);
      const next = state.activeSegmentIndex + 1;
      if (state.segments[next]) {
        state.activeSegmentIndex = next;
        updateCurrentSegmentLabel();
        renderPlaylist();
      }
    }
  }, 300);
};

const setRate = (rate) => {
  state.playbackRate = Number(rate);
  if (htmlVideo) htmlVideo.playbackRate = state.playbackRate;
  if (ytPlayer?.setPlaybackRate) ytPlayer.setPlaybackRate(state.playbackRate);
  persist();
};

const getCurrentTime = () => {
  if (state.sourceType === 'upload' && htmlVideo) return htmlVideo.currentTime || 0;
  if (state.sourceType === 'youtube' && ytPlayer?.getCurrentTime) return ytPlayer.getCurrentTime() || 0;
  return 0;
};

const seekTo = (seconds) => {
  if (state.sourceType === 'upload' && htmlVideo) {
    htmlVideo.currentTime = seconds;
    return;
  }
  if (state.sourceType === 'youtube' && ytPlayer?.seekTo) {
    ytPlayer.seekTo(seconds, true);
  }
};

const playNow = () => {
  if (state.sourceType === 'upload' && htmlVideo) {
    htmlVideo.play();
    return;
  }
  if (state.sourceType === 'youtube' && ytPlayer?.playVideo) {
    ytPlayer.playVideo();
  }
};

const pausePlayback = () => {
  if (state.sourceType === 'upload' && htmlVideo) htmlVideo.pause();
  if (state.sourceType === 'youtube' && ytPlayer?.pauseVideo) ytPlayer.pauseVideo();
};

const playSegment = (index) => {
  const segment = state.segments[index];
  if (!segment) return;
  state.activeSegmentIndex = index;
  updateCurrentSegmentLabel();
  renderPlaylist();
  seekTo(segment.start);
  setTimeout(() => {
    setRate(dom.speedControl.value);
    playNow();
  }, 120);
};

const generatePlaylist = () => {
  if (!state.totalDuration) {
    alert('Load a video first.');
    return;
  }
  const interval = getSelectedInterval();
  state.segments = splitSegments(state.totalDuration, interval);
  state.completed = {};
  state.activeSegmentIndex = null;
  persist();
  updateCurrentSegmentLabel();
  renderPlaylist();
};

const initHtmlVideo = (src) => {
  clearVideo();
  const video = document.createElement('video');
  video.controls = true;
  video.src = src;
  video.preload = 'metadata';
  video.addEventListener('loadedmetadata', () => {
    state.totalDuration = Math.floor(video.duration || 0);
    setDurationLabel();
    if (state.resumeSeconds > 0) video.currentTime = state.resumeSeconds;
    setRate(dom.speedControl.value);
    persist();
  });
  dom.videoContainer.innerHTML = '';
  dom.videoContainer.appendChild(video);
  htmlVideo = video;
  watchSegmentEnd();
};

const initYouTube = (videoId) => {
  if (!ytReady) {
    alert('YouTube API is still loading. Try again in a moment.');
    return;
  }
  clearVideo();
  const holder = document.createElement('div');
  holder.id = 'ytPlayer';
  dom.videoContainer.innerHTML = '';
  dom.videoContainer.appendChild(holder);

  ytPlayer = new YT.Player('ytPlayer', {
    videoId,
    playerVars: { rel: 0, modestbranding: 1 },
    events: {
      onReady: (event) => {
        state.totalDuration = Math.floor(event.target.getDuration() || 0);
        setDurationLabel();
        if (state.resumeSeconds > 0) event.target.seekTo(state.resumeSeconds, true);
        setRate(dom.speedControl.value);
        persist();
      },
    },
  });
  watchSegmentEnd();
};

const loadYouTube = () => {
  const raw = dom.youtubeUrl.value.trim();
  const id = extractYouTubeId(raw);
  if (!id) {
    alert('Invalid YouTube URL.');
    return;
  }
  state.sourceType = 'youtube';
  state.sourceValue = raw;
  dom.sourceLabel.textContent = `Source: YouTube (${id})`;
  persist();
  initYouTube(id);
};

const loadUpload = (file) => {
  if (!file) return;
  const src = URL.createObjectURL(file);
  state.sourceType = 'upload';
  state.sourceValue = file.name;
  dom.sourceLabel.textContent = `Source: upload (${file.name})`;
  persist();
  initHtmlVideo(src);
};

const restoreState = () => {
  if (!state.sourceType) return;
  dom.sourceLabel.textContent = `Source: ${state.sourceType === 'youtube' ? 'YouTube' : 'upload'} (${state.sourceValue || 'saved'})`;
  if (state.totalDuration) setDurationLabel();
  if (state.segments?.length) renderPlaylist();
  updateCurrentSegmentLabel();
};

dom.loadYoutube.addEventListener('click', loadYouTube);
dom.videoUpload.addEventListener('change', (e) => loadUpload(e.target.files?.[0]));
dom.generateSegments.addEventListener('click', generatePlaylist);
dom.speedControl.addEventListener('change', (e) => setRate(e.target.value));

loadSaved();
restoreState();
