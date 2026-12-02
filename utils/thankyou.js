const LETTERS_PATH = './assets/keepsake/letters.json';
const PHOTOS_PATH = './assets/keepsake/photos.json';
const DEFAULT_GUEST_KEY = 'baominh';

let LETTERS_DB = {};
let PHOTOS_DB = [];
let isGuestLocked = false;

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

  const chips = entries.map(([key, item]) => {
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
  });

  chips.push(`
    <button
      type="button"
      data-guest-key="__default__"
      onclick="selectGuest('Bạn', { forceDefault: true })"
      class="guest-chip text-xs bg-paper text-ink/75 border border-dashed border-navy/30 px-3.5 py-1.5 rounded-lg hover:bg-navy hover:text-cream transition cursor-pointer"
    >
      Thư chung
    </button>
  `);

  container.innerHTML = chips.join('');
}

function highlightActiveGuestButton(matchedKey, isDefault = false) {
  const activeKey = isDefault ? '__default__' : matchedKey;
  document.querySelectorAll('.guest-chip').forEach((btn) => {
    const isMatch = activeKey && btn.dataset.guestKey === activeKey;
    if (isMatch) {
      btn.classList.add('bg-navy', 'text-cream', 'border-navy');
      btn.classList.remove('bg-white', 'bg-paper', 'text-navy', 'text-ink/75');
    } else {
      btn.classList.remove('bg-navy', 'text-cream', 'border-navy');
      if (btn.dataset.guestKey === '__default__') {
        btn.classList.add('bg-paper', 'text-ink/75');
      } else {
        btn.classList.add('bg-white', 'text-navy');
      }
    }
  });
}

// Khóa giao diện chọn người khác sau khi đã chọn hoặc mở bằng ?guest=xxx
function lockGuestSelection(displayName, { fromUrl = false } = {}) {
  isGuestLocked = true;

  const pickerBox = document.getElementById('guest-picker-box');
  if (pickerBox) {
    pickerBox.classList.add('hidden');
  }

  // Vô hiệu hóa nút mở modal chọn người ở header
  const navBtn = document.getElementById('nav-guest-btn');
  if (navBtn) {
    navBtn.disabled = true;
    navBtn.classList.add('opacity-70', 'cursor-default');
    navBtn.classList.remove('hover:bg-navy-dark', 'cursor-pointer');
  }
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

  return displayName;
}

function selectGuest(
  rawName,
  { shouldScroll = true, forceDefault = false, fromUrl = false } = {}
) {
  if (isGuestLocked && !fromUrl) return;

  const trimmed = String(rawName || '').trim();
  if (!trimmed) return;

  const found = !forceDefault ? findLetterEntry(trimmed) : null;
  const matchedKey = found ? found.key : null;
  const entry = found ? found.entry : null;
  const isDefault = !entry;

  highlightActiveGuestButton(matchedKey, isDefault);
  const resolvedName = applyLetterData(entry, trimmed, { isDefault });
  lockGuestSelection(resolvedName, { fromUrl });

  // Cập nhật URL query ?guest=... nếu chọn từ nút/modal để dễ copy link nếu cần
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
        driveUrl: item.driveUrl || 'https://drive.google.com',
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
  document.getElementById('lightbox-img').src = photo.url;
  document.getElementById('lightbox-caption').textContent = photo.title;
  document.getElementById('lightbox-sub').textContent = photo.subtitle;
  document.getElementById('lightbox-drive-link').href = photo.driveUrl;
  document.getElementById('lightbox-modal').classList.remove('hidden');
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
      highlightActiveGuestButton(defaultPair.key, false);
      applyLetterData(defaultPair.entry, defaultPair.entry.displayName, {
        isDefault: false,
      });
    }
  }
});