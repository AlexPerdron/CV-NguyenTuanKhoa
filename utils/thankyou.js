const LETTERS_PATH = './assets/keepsake/letters.json';
const PHOTOS_PATH = './assets/keepsake/photos.json';
const DEFAULT_GUEST_KEY = 'baominh';
const DEFAULT_DRIVE_URL =
  'https://drive.google.com/drive/folders/1eDK1JsWVVcAuR--_6i11wP-XWjYmES8t?usp=drive_link';

let LETTERS_DB = {};
let PHOTOS_DB = [];
let isGuestLocked = false;
let currentDriveUrl = DEFAULT_DRIVE_URL;

function normalizeKey(str = '') {
  return str.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function toSlugKey(str = '') {
  return normalizeKey(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');
}

async function loadLettersFromJson() {
  try {
    const res = await fetch(`${LETTERS_PATH}?t=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} (${LETTERS_PATH})`);
    const data = await res.json();

    const normalized = {};
    for (const [key, value] of Object.entries(data || {})) {
      const cleanKey = normalizeKey(key);
      if (cleanKey) {
        normalized[cleanKey] = value;
      }
    }

    LETTERS_DB = normalized;
    console.log(`Loaded letters from ${LETTERS_PATH}:`, Object.keys(LETTERS_DB));
  } catch (err) {
    console.warn(`Could not load ${LETTERS_PATH}:`, err);
  }
}

function findLetterEntry(rawName) {
  const key = normalizeKey(rawName);
  const slug = toSlugKey(rawName);
  if (!key) return null;

  for (const [k, entry] of Object.entries(LETTERS_DB)) {
    const kNorm = normalizeKey(k);
    const kSlug = toSlugKey(k);
    const dNorm = normalizeKey(entry?.displayName);
    const dSlug = toSlugKey(entry?.displayName);

    if (
      kNorm === key ||
      kSlug === slug ||
      (dNorm && dNorm === key) ||
      (dSlug && dSlug === slug)
    ) {
      return { key: kNorm, entry };
    }
  }

  return null;
}

function renderGuestButtons() {
  const container = document.getElementById('guest-buttons-list');
  if (!container) return;

  const entries = Object.entries(LETTERS_DB || {});
  if (!entries.length) {
    container.innerHTML =
      '<span class="text-xs text-ink/60">Đang tải danh sách...</span>';
    return;
  }

  container.innerHTML = entries
    .map(([key, item]) => {
      const label = item?.displayName || key;
      const safeKey = key.replace(/'/g, "\\'");
      return `
        <button
          type="button"
          data-guest-key="${key}"
          onclick="selectGuest('${safeKey}')"
          class="guest-chip text-xs bg-white text-navy border border-navy/20 px-3.5 py-1.5 rounded-lg hover:bg-navy hover:text-cream transition cursor-pointer"
        >
          ${label}
        </button>
      `;
    })
    .join('');
}

function highlightActiveGuestButton(matchedKey) {
  document.querySelectorAll('.guest-chip').forEach((btn) => {
    const isMatch = matchedKey && btn.dataset.guestKey === matchedKey;
    if (isMatch) {
      btn.classList.add('bg-navy', 'text-cream', 'border-navy');
      btn.classList.remove('bg-white', 'text-navy');
    } else {
      btn.classList.remove('bg-navy', 'text-cream', 'border-navy');
      btn.classList.add('bg-white', 'text-navy');
    }
  });
}

function lockGuestSelection() {
  isGuestLocked = true;

  const pickerBox = document.getElementById('guest-picker-box');
  if (pickerBox) {
    pickerBox.classList.add('hidden');
  }

  const navBtn = document.getElementById('nav-guest-btn');
  if (navBtn) {
    navBtn.disabled = true;
    navBtn.classList.add('opacity-70', 'cursor-default');
    navBtn.classList.remove('hover:bg-navy-dark', 'cursor-pointer');
  }
}

function updateDriveLinks(driveUrl) {
  currentDriveUrl = (driveUrl || '').trim() || DEFAULT_DRIVE_URL;
  document.querySelectorAll('[data-guest-drive-link]').forEach((el) => {
    el.href = currentDriveUrl;
  });
}

function applyLetterData(entry, fallbackName) {
  const displayName = entry?.displayName || fallbackName.trim();
  const paragraphs = entry?.paragraphs?.length
    ? entry.paragraphs
    : [
        `Cảm ơn ${displayName} rất nhiều vì đã dành thời gian đến dự buổi lễ tốt nghiệp của Khoa tại Hội trường Trần Chí Đáo ngày 29-11-2026.`,
        'Sự hiện diện của bạn đã làm cho ngày hôm đó trở nên trọn vẹn và đáng nhớ hơn rất nhiều.',
        'Chúc bạn luôn bình an, nhiều sức khỏe và gặt hái thật nhiều thành công trên chặng đường sắp tới!',
      ];

  const heroNameEl = document.getElementById('hero-guest-name');
  const navBadgeEl = document.getElementById('nav-guest-badge');
  const salutationEl = document.getElementById('letter-salutation');
  const bodyEl = document.getElementById('letter-body');

  if (heroNameEl) heroNameEl.textContent = `${displayName}.`;
  if (navBadgeEl) navBadgeEl.textContent = `For ${displayName}`;
  if (salutationEl) salutationEl.textContent = `Dear ${displayName},`;

  if (bodyEl) {
    bodyEl.innerHTML = paragraphs.map((p) => `<p>${p}</p>`).join('');
  }

  updateDriveLinks(entry?.photoLink);

  return displayName;
}

function selectGuest(
  rawName,
  { shouldScroll = true, fromUrl = false } = {}
) {
  if (isGuestLocked && !fromUrl) return;

  const trimmed = String(rawName || '').trim();
  if (!trimmed) return;

  const found = findLetterEntry(trimmed);
  const matchedKey = found ? found.key : null;
  const entry = found ? found.entry : null;

  highlightActiveGuestButton(matchedKey);
  applyLetterData(entry, trimmed);
  lockGuestSelection();

  if (!fromUrl && window.history?.replaceState) {
    const url = new URL(window.location.href);
    const paramValue = matchedKey || encodeURIComponent(trimmed);
    url.searchParams.set('guest', paramValue);
    window.history.replaceState({}, '', url.toString());
  }

  toggleLetter(true);

  if (shouldScroll) {
    document
      .getElementById('letter-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  }
}

function toggleLetter(forceOpen) {
  const box = document.getElementById('letter-box');
  const flap = document.getElementById('env-top-flap');
  const closedScreen = document.getElementById('letter-closed-screen');
  const openContent = document.getElementById('letter-open-content');

  if (!box || !closedScreen || !openContent) return;

  const isCurrentlyOpen = box.dataset.open === 'true';
  const nextOpen =
    typeof forceOpen === 'boolean' ? forceOpen : !isCurrentlyOpen;

  box.dataset.open = String(nextOpen);

  if (nextOpen) {
    if (flap) {
      flap.classList.remove('max-h-32', 'max-h-36', 'opacity-100');
      flap.classList.add('max-h-0', 'opacity-0');
    }
    closedScreen.classList.add('hidden');

    openContent.classList.remove('hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        openContent.classList.remove('opacity-0', 'translate-y-3');
        openContent.classList.add('opacity-100', 'translate-y-0');
      });
    });
  } else {
    openContent.classList.add('opacity-0', 'translate-y-3');
    openContent.classList.remove('opacity-100', 'translate-y-0');

    setTimeout(() => {
      openContent.classList.add('hidden');
      closedScreen.classList.remove('hidden');
      if (flap) {
        flap.classList.remove('max-h-0', 'opacity-0');
        flap.classList.add('max-h-32', 'opacity-100');
      }
    }, 260);
  }
}

function unlockLetter() {
  toggleLetter(true);
}

function handleModalLookup(e) {
  e.preventDefault();
  if (isGuestLocked) return;
  const val = document.getElementById('modal-name-input')?.value || '';
  if (val.trim()) {
    selectGuest(val);
    closeGuestModal();
  }
}

function openGuestModal() {
  if (isGuestLocked) return;
  document.getElementById('guest-modal')?.classList.remove('hidden');
  document.getElementById('modal-name-input')?.focus();
}

function closeGuestModal() {
  document.getElementById('guest-modal')?.classList.add('hidden');
}

async function loadPhotosFromJson() {
  try {
    const res = await fetch(`${PHOTOS_PATH}?t=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} (${PHOTOS_PATH})`);
    const data = await res.json();

    const list = Array.isArray(data) ? data : Object.values(data || {});
    PHOTOS_DB = list
      .filter((item) => item && item.url)
      .map((item, idx) => ({
        id: item.id ?? idx + 1,
        category: item.category || 'guests',
        title: item.title || 'Graduation Memory',
        subtitle: item.subtitle || `0${idx + 1} / 29·11·2026`,
        url: item.url,
        driveUrl: item.driveUrl || '',
      }));
  } catch (err) {
    console.warn(`Could not load ${PHOTOS_PATH}:`, err);
  }
}

function renderPhotos(filter = 'all') {
  const grid = document.getElementById('photo-grid');
  if (!grid) return;

  const filtered =
    filter === 'all'
      ? PHOTOS_DB
      : PHOTOS_DB.filter((p) => p.category === filter);

  grid.innerHTML = filtered
    .map(
      (photo, idx) => `
        <div
          onclick="openLightbox(${photo.id})"
          class="polaroid-card cursor-pointer bg-paper p-3 pb-6 border border-navy/15 shadow-polaroid ${idx % 2 === 0 ? '-rotate-1' : 'rotate-1'}"
        >
          <div class="aspect-[4/3] bg-slate-tint overflow-hidden">
            <img src="${photo.url}" alt="${photo.title}" loading="lazy" class="w-full h-full object-cover" />
          </div>
          <div class="mt-4 px-1">
            <p class="font-script text-2xl text-navy">${photo.title}</p>
            <p class="text-[10px] uppercase tracking-widest text-ink/50 mt-1">${photo.subtitle}</p>
          </div>
        </div>
      `
    )
    .join('');
}

function openLightbox(id) {
  const photo = PHOTOS_DB.find((p) => p.id === id);
  if (!photo) return;

  const imgEl = document.getElementById('lightbox-img');
  const dlEl = document.getElementById('lightbox-drive-link');

  imgEl.src = photo.url;
  imgEl.dataset.filename = `${toSlugKey(photo.title) || `photo-${photo.id}`}`;
  document.getElementById('lightbox-caption').textContent = photo.title;
  document.getElementById('lightbox-sub').textContent = photo.subtitle;

  if (dlEl) {
    dlEl.dataset.downloadUrl = photo.url;
    dlEl.dataset.fallbackUrl = photo.driveUrl || currentDriveUrl;
    dlEl.href = photo.url;
  }

  document.getElementById('lightbox-modal').classList.remove('hidden');
}

async function downloadLightboxImage(event) {
  if (event) event.preventDefault();

  const imgEl = document.getElementById('lightbox-img');
  const dlEl = document.getElementById('lightbox-drive-link');
  const src = imgEl?.currentSrc || imgEl?.src || dlEl?.dataset.downloadUrl || '';
  const fallbackUrl = dlEl?.dataset.fallbackUrl || src;

  if (!src) return;

  try {
    const res = await fetch(src, { mode: 'cors' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const blob = await res.blob();
    const extFromMime = (blob.type.split('/')[1] || 'jpg')
      .split('+')[0]
      .replace('jpeg', 'jpg');
    const extFromUrl = src.split('?')[0].split('.').pop()?.toLowerCase();
    const ext = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extFromUrl)
      ? extFromUrl
      : extFromMime;

    const baseName = imgEl?.dataset.filename || 'graduation-memory';
    const blobUrl = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${baseName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  } catch (err) {
    console.warn('Direct fetch download blocked or failed, opening fallback:', err);
    if (fallbackUrl) {
      window.open(fallbackUrl, '_blank', 'noopener');
    }
  }
}

function closeLightbox() {
  document.getElementById('lightbox-modal').classList.add('hidden');
}

function runTypewriterNote(elementId, speed = 42, loopDelay = 5000) {
  const el = document.getElementById(elementId);
  if (!el) return;

  const fullText = el.dataset.fullText || el.textContent.trim();
  if (!fullText) return;

  if (el._loopTimer) {
    clearTimeout(el._loopTimer);
  }

  let index = 0;
  el.textContent = '';

  const cursor = document.createElement('span');
  cursor.textContent = '|';
  cursor.className = 'inline-block ml-0.5 text-navy font-bold animate-pulse';
  el.appendChild(cursor);

  function step() {
    if (index < fullText.length) {
      cursor.insertAdjacentText('beforebegin', fullText.charAt(index));
      index += 1;

      const char = fullText.charAt(index - 1);
      const delay = /[.!?,—]/.test(char) ? speed * 4.5 : speed;
      el._loopTimer = setTimeout(step, delay);
    } else {
      el._loopTimer = setTimeout(() => {
        runTypewriterNote(elementId, speed, loopDelay);
      }, loopDelay);
    }
  }

  step();
}

window.addEventListener('DOMContentLoaded', async () => {
  if (window.lucide?.createIcons) {
    window.lucide.createIcons();
  }

  await Promise.all([loadPhotosFromJson(), loadLettersFromJson()]);
  renderPhotos('all');
  renderGuestButtons();

  const noteEl = document.getElementById('running-note-text');
  if (noteEl) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            runTypewriterNote('running-note-text', 42, 5000);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.25 }
    );
    observer.observe(noteEl);
  }

  const params = new URLSearchParams(window.location.search);
  const guestParam = params.get('guest')?.trim();

  if (guestParam) {
    selectGuest(guestParam, { shouldScroll: false, fromUrl: true });
  } else {
    const defaultPair = findLetterEntry(DEFAULT_GUEST_KEY);
    if (defaultPair) {
      highlightActiveGuestButton(defaultPair.key);
      applyLetterData(defaultPair.entry, defaultPair.entry.displayName);
    } else {
      updateDriveLinks(DEFAULT_DRIVE_URL);
    }
  }
});