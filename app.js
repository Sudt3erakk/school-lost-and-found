// ============================================================================
// School Lost & Found — Main Application Logic
// ============================================================================

const SUPABASE_URL = 'https://qoxikwuabozvnaodyzwy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_4FPYj4n3BsP-iPfR610VmA_RJ7abBRc';
const STORAGE_BUCKET = 'item-images';
// Single source of truth for the teacher mailbox domain. Sign-up and login
// must always use the same value, otherwise new teachers cannot log in.
const TEACHER_EMAIL_DOMAIN = 'school.local';

// ----------------------------------------------------------------------------
// Fatal error screen (e.g. the Supabase CDN script failed to load)
// ----------------------------------------------------------------------------

function renderFatalError(detail) {
  const paint = () => {
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4';

    const card = document.createElement('div');
    card.className = 'bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 text-center';

    const icon = document.createElement('div');
    icon.className = 'w-12 h-12 mx-auto mb-3 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center text-xl font-bold';
    icon.textContent = '!';

    const title = document.createElement('h2');
    title.className = 'text-base font-bold text-slate-900';
    title.textContent = 'โหลดระบบไม่สำเร็จ';

    const desc = document.createElement('p');
    desc.className = 'text-sm text-slate-600 mt-1.5 leading-relaxed';
    desc.textContent = 'ไม่สามารถโหลดไลบรารีที่ใช้เชื่อมต่อฐานข้อมูลได้ กรุณาตรวจสอบอินเทอร์เน็ตของอุปกรณ์ แล้วกด "ลองอีกครั้ง"';

    const detailEl = document.createElement('p');
    detailEl.className = 'text-[11px] text-slate-400 mt-2 break-words';
    detailEl.textContent = detail || '';

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'mt-5 w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition-colors';
    retry.textContent = 'ลองอีกครั้ง';
    retry.addEventListener('click', () => window.location.reload());

    card.append(icon, title, desc, detailEl, retry);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    document.body.classList.add('overflow-hidden');
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', paint);
  } else {
    paint();
  }
}

if (!window.supabase || typeof window.supabase.createClient !== 'function') {
  renderFatalError('Supabase JS SDK is not loaded (CDN blocked or offline).');
  throw new Error('Supabase JS SDK is not available');
}

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

// Application State
const state = {
  user: null,
  profile: null,
  items: [],
  studentFilters: {
    search: '',
    category: 'all',
    status: 'all'
  },
  teacherFilters: {
    search: '',
    status: 'all'
  },
  compressedImageBlob: null,
  pendingDeleteItem: null,
  deferredInstallPrompt: null,
  teacherInviteCode: null
};

// DOM References
const el = {
  toastContainer: document.getElementById('toast-container'),
  loadingOverlay: document.getElementById('loading-overlay'),
  loadingText: document.getElementById('loading-text'),

  appHeader: document.getElementById('app-header'),
  headerRoleBadge: document.getElementById('header-role-badge'),
  headerUserInfo: document.getElementById('header-user-info'),
  btnRefresh: document.getElementById('btn-refresh'),
  btnLogout: document.getElementById('btn-logout'),

  authView: document.getElementById('auth-view'),
  tabRoleStudent: document.getElementById('tab-role-student'),
  tabRoleTeacher: document.getElementById('tab-role-teacher'),
  studentAuthPanel: document.getElementById('student-auth-panel'),
  teacherAuthPanel: document.getElementById('teacher-auth-panel'),
  subtabStudentLogin: document.getElementById('subtab-student-login'),
  subtabStudentRegister: document.getElementById('subtab-student-register'),

  formStudentLogin: document.getElementById('form-student-login'),
  studentLoginId: document.getElementById('student-login-id'),
  studentLoginPassword: document.getElementById('student-login-password'),

  formStudentRegister: document.getElementById('form-student-register'),
  studentRegId: document.getElementById('student-reg-id'),
  studentRegName: document.getElementById('student-reg-name'),
  studentRegClassroom: document.getElementById('student-reg-classroom'),
  studentRegPassword: document.getElementById('student-reg-password'),

  formTeacherLogin: document.getElementById('form-teacher-login'),
  teacherLoginId: document.getElementById('teacher-login-id'),
  teacherLoginPassword: document.getElementById('teacher-login-password'),

  pwaInstallBanner: document.getElementById('pwa-install-banner'),
  pwaInstallDesc: document.getElementById('pwa-install-desc'),
  btnPwaInstall: document.getElementById('btn-pwa-install'),

  studentView: document.getElementById('student-view'),
  studentStatTotal: document.getElementById('student-stat-total'),
  studentStatAvailable: document.getElementById('student-stat-available'),
  studentStatClaimed: document.getElementById('student-stat-claimed'),
  studentSearchInput: document.getElementById('student-search-input'),
  studentStatusFilter: document.getElementById('student-status-filter'),
  studentCategoryChips: document.getElementById('student-category-chips'),
  studentItemsGrid: document.getElementById('student-items-grid'),
  studentEmptyState: document.getElementById('student-empty-state'),

  teacherView: document.getElementById('teacher-view'),
  formAddItem: document.getElementById('form-add-item'),
  itemTitle: document.getElementById('item-title'),
  itemCategory: document.getElementById('item-category'),
  itemFoundDate: document.getElementById('item-found-date'),
  itemFoundLocation: document.getElementById('item-found-location'),
  itemPickupLocation: document.getElementById('item-pickup-location'),
  itemImageInput: document.getElementById('item-image-input'),
  imagePlaceholderBox: document.getElementById('image-placeholder-box'),
  imagePreviewBox: document.getElementById('image-preview-box'),
  itemImagePreview: document.getElementById('item-image-preview'),
  itemImageMeta: document.getElementById('item-image-meta'),

  teacherItemCount: document.getElementById('teacher-item-count'),
  teacherSearchInput: document.getElementById('teacher-search-input'),
  teacherStatusFilter: document.getElementById('teacher-status-filter'),
  teacherItemsList: document.getElementById('teacher-items-list'),
  teacherEmptyState: document.getElementById('teacher-empty-state'),

  detailModal: document.getElementById('detail-modal'),
  modalCloseBtn: document.getElementById('modal-close-btn'),
  modalImage: document.getElementById('modal-image'),
  modalStatusBadge: document.getElementById('modal-status-badge'),
  modalCategoryBadge: document.getElementById('modal-category-badge'),
  modalTitle: document.getElementById('modal-title'),
  modalFoundLocation: document.getElementById('modal-found-location'),
  modalFoundDate: document.getElementById('modal-found-date'),
  modalPickupLocation: document.getElementById('modal-pickup-location'),

  confirmModal: document.getElementById('confirm-modal'),
  confirmModalDesc: document.getElementById('confirm-modal-desc'),
  confirmCancelBtn: document.getElementById('confirm-cancel-btn'),
  confirmDeleteBtn: document.getElementById('confirm-delete-btn'),

  btnTeacherRegister: document.getElementById('btn-teacher-register'),
  teacherRegisterModal: document.getElementById('teacher-register-modal'),
  teacherRegClose: document.getElementById('teacher-reg-close'),
  teacherRegStepLabel: document.getElementById('teacher-reg-step-label'),
  formTeacherCode: document.getElementById('form-teacher-code'),
  teacherRegCode: document.getElementById('teacher-reg-code'),
  formTeacherRegister: document.getElementById('form-teacher-register'),
  teacherRegId: document.getElementById('teacher-reg-id'),
  teacherRegName: document.getElementById('teacher-reg-name'),
  teacherRegEmail: document.getElementById('teacher-reg-email'),
  teacherRegPassword: document.getElementById('teacher-reg-password')
};

// ============================================================================
// UI Helpers: Loading, Toast, Date & Formatting
// ============================================================================

function showLoading(message = 'กำลังดำเนินการ...') {
  el.loadingText.textContent = message;
  el.loadingOverlay.classList.remove('hidden');
}

function hideLoading() {
  el.loadingOverlay.classList.add('hidden');
}

function showToast(message, type = 'info') {
  const styles = {
    success: 'bg-emerald-600 text-white shadow-emerald-200',
    error: 'bg-rose-600 text-white shadow-rose-200',
    info: 'bg-slate-800 text-white shadow-slate-200'
  };

  const icons = {
    success: '✓',
    error: '✕',
    info: 'ℹ'
  };

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-lg text-sm font-medium animate-toast-in ${styles[type] || styles.info}`;

  const iconSpan = document.createElement('span');
  iconSpan.className = 'w-5 h-5 rounded-full bg-white/20 flex items-center justify-center text-xs font-bold shrink-0';
  iconSpan.textContent = icons[type] || icons.info;

  const textSpan = document.createElement('span');
  textSpan.className = 'flex-1 leading-snug';
  textSpan.textContent = message;

  toast.appendChild(iconSpan);
  toast.appendChild(textSpan);
  el.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('opacity-0', 'transition-opacity', 'duration-200');
    setTimeout(() => toast.remove(), 220);
  }, 3600);
}

function formatThaiDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStatusBadgeMeta(status) {
  if (status === 'claimed') {
    return {
      label: 'คืนแล้ว',
      className: 'bg-emerald-100 text-emerald-700 border border-emerald-200'
    };
  }
  return {
    label: 'รอเจ้าของมารับ',
    className: 'bg-amber-100 text-amber-800 border border-amber-200'
  };
}

function translateAuthError(error) {
  const msg = (error?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'รหัสประจำตัว/ชื่อผู้ใช้ หรือรหัสผ่านไม่ถูกต้อง';
  }
  if (msg.includes('user already registered')) {
    return 'เลขประจำตัวนักเรียนนี้ลงทะเบียนแล้ว กรุณาเข้าสู่ระบบ';
  }
  if (msg.includes('password should be at least')) {
    return 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
  }
  if (msg.includes('email rate limit')) {
    return 'ทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่';
  }
  if (msg.includes('email not confirmed')) {
    return 'อีเมลนี้ยังไม่ได้ยืนยัน กรุณาตรวจสอบกล่องจดหมายหรือให้ครูผู้ดูแลยืนยันบัญชีให้ก่อนเข้าสู่ระบบ';
  }
  if (msg.includes('invalid email')) {
    return 'รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบเลขประจำตัวหรืออีเมลที่กรอก';
  }
  if (msg.includes('invalid_teacher_code')) {
    return 'รหัสผ่านสำหรับครูไม่ถูกต้อง กรุณาตรวจสอบหรือติดต่อผู้ดูแลระบบ';
  }
  if (msg.includes('not_authenticated')) {
    return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่แล้วลองอีกครั้ง';
  }
  return error?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ';
}

// ============================================================================
// View Routing & Auth Tabs
// ============================================================================

function switchRoleTab(role) {
  const isStudent = role === 'student';

  el.tabRoleStudent.className = isStudent
    ? 'py-2.5 px-3 rounded-xl text-sm font-semibold transition-all bg-white text-indigo-600 shadow-xs'
    : 'py-2.5 px-3 rounded-xl text-sm font-semibold transition-all text-slate-600 hover:text-slate-900';

  el.tabRoleTeacher.className = !isStudent
    ? 'py-2.5 px-3 rounded-xl text-sm font-semibold transition-all bg-white text-slate-900 shadow-xs'
    : 'py-2.5 px-3 rounded-xl text-sm font-semibold transition-all text-slate-600 hover:text-slate-900';

  el.studentAuthPanel.classList.toggle('hidden', !isStudent);
  el.teacherAuthPanel.classList.toggle('hidden', isStudent);
}

function switchStudentSubTab(mode) {
  const isLogin = mode === 'login';

  el.subtabStudentLogin.className = isLogin
    ? 'flex-1 pb-2.5 text-sm font-semibold border-b-2 border-indigo-600 text-indigo-600 transition-colors'
    : 'flex-1 pb-2.5 text-sm font-semibold border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition-colors';

  el.subtabStudentRegister.className = !isLogin
    ? 'flex-1 pb-2.5 text-sm font-semibold border-b-2 border-indigo-600 text-indigo-600 transition-colors'
    : 'flex-1 pb-2.5 text-sm font-semibold border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition-colors';

  el.formStudentLogin.classList.toggle('hidden', !isLogin);
  el.formStudentRegister.classList.toggle('hidden', isLogin);
}

function showAuthView() {
  el.appHeader.classList.add('hidden');
  el.studentView.classList.add('hidden');
  el.teacherView.classList.add('hidden');
  el.authView.classList.remove('hidden');
}

function showDashboardForRole(profile) {
  el.authView.classList.add('hidden');
  el.appHeader.classList.remove('hidden');

  const isTeacher = profile.role === 'teacher';

  if (isTeacher) {
    el.headerRoleBadge.textContent = 'คุณครู';
    el.headerRoleBadge.className = 'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-900 text-white';
    el.headerUserInfo.textContent = profile.full_name || profile.identifier || 'ผู้ดูแลระบบ';
    el.studentView.classList.add('hidden');
    el.teacherView.classList.remove('hidden');
  } else {
    el.headerRoleBadge.textContent = 'นักเรียน';
    el.headerRoleBadge.className = 'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 text-indigo-700';
    const roomPart = profile.classroom ? ` • ${profile.classroom}` : '';
    const idPart = profile.identifier ? ` (${profile.identifier})` : '';
    el.headerUserInfo.textContent = `${profile.full_name || 'นักเรียน'}${idPart}${roomPart}`;
    el.teacherView.classList.add('hidden');
    el.studentView.classList.remove('hidden');
  }
}

// ============================================================================
// Authentication & Profile Resolution
// ============================================================================

async function fetchUserProfile(userId) {
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id, identifier, full_name, classroom, role, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function createProfileFromMetadata(user) {
  const meta = user?.user_metadata || {};

  // Teacher profiles must come from register_teacher_profile (invite code RPC)
  if (meta.role === 'teacher') return null;

  // Only rebuild the profile for accounts made by the app sign-up form, which
  // always writes identifier and role into the metadata. Teacher accounts made
  // from the Supabase Dashboard have neither, so they are left untouched and
  // must be set up by the teacher in charge.
  const fromAppSignUp = Boolean(meta.identifier) || Boolean(meta.role);
  if (!fromAppSignUp) return null;

  const emailLocalPart = (user?.email || '').split('@')[0];

  const identifier = String(meta.identifier || '').trim() || emailLocalPart;
  const fullName = String(meta.full_name || '').trim() || identifier;
  const classroom = String(meta.classroom || '').trim() || null;
  const role = meta.role === 'teacher' ? 'teacher' : 'student';

  if (!identifier) return null;

  const { data, error } = await supabaseClient
    .from('profiles')
    .upsert(
      {
        id: user.id,
        identifier,
        full_name: fullName,
        classroom,
        role
      },
      { onConflict: 'id' }
    )
    .select('id, identifier, full_name, classroom, role, created_at')
    .single();

  if (error) throw error;
  return data;
}

async function resolveSessionAndLoad(session) {
  if (!session || !session.user) {
    state.user = null;
    state.profile = null;
    state.items = [];
    showAuthView();
    return;
  }

  state.user = session.user;

  try {
    let profile = await fetchUserProfile(session.user.id);

    // No profile row yet: this happens when Supabase "Confirm email" was ON at
    // sign-up, so the row could not be written without a session. Rebuild it
    // from the sign-up metadata instead of signing the user out.
    if (!profile) {
      // A teacher that signed up while "Confirm email" was ON left the invite
      // code on this device. Use it now so the teacher role is granted by the
      // server-side RPC instead of being guessed on the client.
      let pendingCode = null;
      try {
        pendingCode = localStorage.getItem('pendingTeacherCode');
      } catch (storageErr) {
        pendingCode = null;
      }

      if (pendingCode) {
        try {
          profile = await registerTeacherProfile(pendingCode, null, null);
          try {
            localStorage.removeItem('pendingTeacherCode');
          } catch (storageErr) {
            console.warn('Could not clear pending teacher code:', storageErr);
          }
          showToast('ยืนยันสิทธิ์ครูให้บัญชีนี้แล้ว', 'success');
        } catch (teacherErr) {
          console.warn('Pending teacher code rejected:', teacherErr);
        }
      }
    }

    if (!profile) {
      profile = await createProfileFromMetadata(session.user);
      if (profile) {
        showToast('สร้างข้อมูลโปรไฟล์ให้อัตโนมัติแล้ว', 'info');
      }
    }

    if (!profile) {
      showToast('ไม่พบข้อมูลโปรไฟล์ผู้ใช้ในระบบ กรุณาติดต่อครูผู้ดูแล', 'error');
      await supabaseClient.auth.signOut();
      showAuthView();
      return;
    }

    state.profile = profile;
    showDashboardForRole(profile);
    await loadItems();
  } catch (err) {
    console.error('Profile resolution error:', err);
    showToast(`โหลดข้อมูลผู้ใช้ไม่สำเร็จ: ${err.message}`, 'error');
    showAuthView();
  }
}

async function handleStudentRegister(e) {
  e.preventDefault();

  const identifierInput = el.studentRegId.value.trim();
  const fullName = el.studentRegName.value.trim();
  const classroom = el.studentRegClassroom.value.trim();
  const password = el.studentRegPassword.value;

  if (!identifierInput || !fullName || !classroom) {
    showToast('กรุณากรอกข้อมูลให้ครบทุกช่อง', 'error');
    return;
  }
  if (password.length < 6) {
    showToast('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร', 'error');
    return;
  }

  // Accept a student ID (e.g. 25007) or a full email address, same as login
  let identifier = identifierInput;
  let email = '';

  if (identifierInput.includes('@')) {
    identifier = identifierInput.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
      showToast('รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง', 'error');
      return;
    }
    email = identifier;
  } else {
    if (!/^[A-Za-z0-9._-]+$/.test(identifierInput)) {
      showToast('เลขประจำตัวนักเรียนใช้ได้เฉพาะอักษรอังกฤษ ตัวเลข จุด ขีดกลาง และขีดล่าง', 'error');
      return;
    }
    email = `${identifierInput}@student.school.local`;
  }

  showLoading('กำลังสมัครสมาชิก...');

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          identifier,
          full_name: fullName,
          classroom,
          role: 'student'
        }
      }
    });

    if (error) throw error;
    if (!data.user) throw new Error('ไม่สามารถสร้างบัญชีผู้ใช้ได้');

    el.formStudentRegister.reset();

    // No session means Supabase "Confirm email" is ON. The profile row cannot
    // be written without a session (RLS blocks anonymous writes), so stop here
    // without throwing: the account exists and must not look like a failure.
    if (!data.session) {
      switchStudentSubTab('login');
      el.studentLoginId.value = identifierInput;
      showToast('สมัครสมาชิกสำเร็จ กรุณายืนยันอีเมลแล้วเข้าสู่ระบบอีกครั้ง', 'success');
      return;
    }

    const { error: profileError } = await supabaseClient
      .from('profiles')
      .upsert(
        {
          id: data.user.id,
          identifier,
          full_name: fullName,
          classroom,
          role: 'student'
        },
        { onConflict: 'id' }
      );

    if (profileError) throw profileError;

    await resolveSessionAndLoad(data.session);
    showToast('สมัครสมาชิกสำเร็จ ยินดีต้อนรับ!', 'success');
  } catch (err) {
    console.error('Student register error:', err);
    showToast(translateAuthError(err), 'error');
  } finally {
    hideLoading();
  }
}

async function handleStudentLogin(e) {
  e.preventDefault();

  const identifier = el.studentLoginId.value.trim();
  const password = el.studentLoginPassword.value;

  if (!identifier || !password) {
    showToast('กรุณากรอกเลขประจำตัวและรหัสผ่าน', 'error');
    return;
  }

  const email = identifier.includes('@') ? identifier : `${identifier}@student.school.local`;
  showLoading('กำลังเข้าสู่ระบบ...');

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) throw error;

    el.formStudentLogin.reset();
    await resolveSessionAndLoad(data.session);
    showToast('เข้าสู่ระบบสำเร็จ', 'success');
  } catch (err) {
    console.error('Student login error:', err);
    showToast(translateAuthError(err), 'error');
  } finally {
    hideLoading();
  }
}

// Same normalization for sign-up and login: trim, lower-case and drop a
// duplicated domain suffix (e.g. "teacher2@school.local" typed twice).
function normalizeTeacherIdentifier(value) {
  let raw = String(value || '').trim().toLowerCase().replace(/\s+/g, '');
  const at = raw.indexOf('@');

  if (at === -1) return raw;

  const local = raw.slice(0, at);
  const domain = raw.slice(at + 1);
  return domain ? `${local}@${domain}` : local;
}

async function handleTeacherLogin(e) {
  e.preventDefault();

  const rawInput = normalizeTeacherIdentifier(el.teacherLoginId.value);
  const password = el.teacherLoginPassword.value;

  if (!rawInput || !password) {
    showToast('กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่าน', 'error');
    return;
  }

  const email = rawInput.includes('@') ? rawInput : `${rawInput}@${TEACHER_EMAIL_DOMAIN}`;
  showLoading('กำลังเข้าสู่ระบบครู...');

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) throw error;

    el.formTeacherLogin.reset();
    await resolveSessionAndLoad(data.session);
    showToast('เข้าสู่ระบบสำเร็จ', 'success');
  } catch (err) {
    console.error('Teacher login error:', err);
    showToast(translateAuthError(err), 'error');
  } finally {
    hideLoading();
  }
}

async function handleLogout() {
  showLoading('กำลังออกจากระบบ...');
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
    state.user = null;
    state.profile = null;
    state.items = [];
    showAuthView();
    showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
  } catch (err) {
    console.error('Sign out error:', err);
    showToast(`ออกจากระบบไม่สำเร็จ: ${err.message}`, 'error');
  } finally {
    hideLoading();
  }
}

// ============================================================================
// Data Loading & Rendering
// ============================================================================

async function loadItems(silent = false) {
  if (!silent) showLoading('กำลังโหลดรายการสิ่งของ...');
  try {
    const { data, error } = await supabaseClient
      .from('items')
      .select('id, title, category, found_location, found_date, pickup_location, image_url, status, created_by, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    state.items = data || [];

    if (state.profile?.role === 'teacher') {
      renderTeacherItems();
    } else {
      renderStudentItems();
    }
  } catch (err) {
    console.error('Load items error:', err);
    showToast(`โหลดรายการไม่สำเร็จ: ${err.message}`, 'error');
  } finally {
    if (!silent) hideLoading();
  }
}

// ---------------- Student Dashboard (Read-only) ----------------

function renderStudentItems() {
  const total = state.items.length;
  const availableCount = state.items.filter((i) => i.status === 'available').length;
  const claimedCount = state.items.filter((i) => i.status === 'claimed').length;

  el.studentStatTotal.textContent = total;
  el.studentStatAvailable.textContent = availableCount;
  el.studentStatClaimed.textContent = claimedCount;

  const searchQ = state.studentFilters.search.trim().toLowerCase();
  const catQ = state.studentFilters.category;
  const statusQ = state.studentFilters.status;

  const filtered = state.items.filter((item) => {
    const matchesSearch = !searchQ || (item.title || '').toLowerCase().includes(searchQ);
    const matchesCategory = catQ === 'all' || item.category === catQ;
    const matchesStatus = statusQ === 'all' || item.status === statusQ;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  el.studentItemsGrid.innerHTML = '';

  if (filtered.length === 0) {
    el.studentEmptyState.classList.remove('hidden');
    return;
  }

  el.studentEmptyState.classList.add('hidden');
  const fragment = document.createDocumentFragment();

  filtered.forEach((item) => {
    const badge = getStatusBadgeMeta(item.status);

    const card = document.createElement('article');
    card.className = 'group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md hover:border-indigo-200 transition-all cursor-pointer flex flex-col';
    card.addEventListener('click', () => openDetailModal(item));

    // Image box
    const imgWrap = document.createElement('div');
    imgWrap.className = 'relative aspect-[4/3] bg-slate-100 overflow-hidden';

    const img = document.createElement('img');
    img.src = item.image_url || './icons/icon-192.png';
    img.alt = item.title || 'สิ่งของที่พบ';
    img.loading = 'lazy';
    img.className = 'w-full h-full object-cover group-hover:scale-105 transition-transform duration-300';
    imgWrap.appendChild(img);

    const statusPill = document.createElement('span');
    statusPill.className = `absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold shadow-xs ${badge.className}`;
    statusPill.textContent = badge.label;
    imgWrap.appendChild(statusPill);

    // Body
    const body = document.createElement('div');
    body.className = 'p-3 flex-1 flex flex-col justify-between gap-2';

    const topGroup = document.createElement('div');

    const catTag = document.createElement('span');
    catTag.className = 'inline-block text-[10px] font-medium text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md mb-1';
    catTag.textContent = item.category || 'อื่น ๆ';

    const titleEl = document.createElement('h3');
    titleEl.className = 'text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug';
    titleEl.textContent = item.title;

    topGroup.appendChild(catTag);
    topGroup.appendChild(titleEl);

    const meta = document.createElement('div');
    meta.className = 'text-[11px] text-slate-500 space-y-0.5 pt-1 border-t border-slate-100';

    const locP = document.createElement('p');
    locP.className = 'truncate';
    locP.textContent = `📍 ${item.found_location || '-'}`;

    const dateP = document.createElement('p');
    dateP.textContent = `📅 ${formatThaiDate(item.found_date)}`;

    meta.appendChild(locP);
    meta.appendChild(dateP);

    body.appendChild(topGroup);
    body.appendChild(meta);

    card.appendChild(imgWrap);
    card.appendChild(body);
    fragment.appendChild(card);
  });

  el.studentItemsGrid.appendChild(fragment);
}

// ---------------- Teacher Dashboard (CRUD) ----------------

function renderTeacherItems() {
  const searchQ = state.teacherFilters.search.trim().toLowerCase();
  const statusQ = state.teacherFilters.status;

  const filtered = state.items.filter((item) => {
    const matchesSearch = !searchQ || (item.title || '').toLowerCase().includes(searchQ);
    const matchesStatus = statusQ === 'all' || item.status === statusQ;
    return matchesSearch && matchesStatus;
  });

  el.teacherItemCount.textContent = `แสดง ${filtered.length} จากทั้งหมด ${state.items.length} รายการ`;
  el.teacherItemsList.innerHTML = '';

  if (filtered.length === 0) {
    el.teacherEmptyState.classList.remove('hidden');
    return;
  }

  el.teacherEmptyState.classList.add('hidden');
  const fragment = document.createDocumentFragment();

  filtered.forEach((item) => {
    const badge = getStatusBadgeMeta(item.status);
    const isClaimed = item.status === 'claimed';

    const row = document.createElement('div');
    row.className = 'flex flex-col sm:flex-row gap-3 p-3 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white transition-colors';

    // Thumbnail
    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'w-full sm:w-24 h-40 sm:h-24 rounded-xl overflow-hidden bg-slate-200 shrink-0 focus:outline-none';
    thumbBtn.addEventListener('click', () => openDetailModal(item));

    const img = document.createElement('img');
    img.src = item.image_url || './icons/icon-192.png';
    img.alt = item.title || 'สิ่งของที่พบ';
    img.loading = 'lazy';
    img.className = 'w-full h-full object-cover';
    thumbBtn.appendChild(img);

    // Info
    const info = document.createElement('div');
    info.className = 'flex-1 min-w-0 flex flex-col justify-between gap-2';

    const headerRow = document.createElement('div');
    headerRow.className = 'flex items-start justify-between gap-2';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'min-w-0';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'text-left text-sm font-bold text-slate-900 hover:text-indigo-600 truncate block w-full';
    titleBtn.textContent = item.title;
    titleBtn.addEventListener('click', () => openDetailModal(item));

    const subText = document.createElement('p');
    subText.className = 'text-xs text-slate-500 mt-0.5 truncate';
    subText.textContent = `${item.category || '-'} • พบที่ ${item.found_location || '-'} (${formatThaiDate(item.found_date)})`;

    const pickupText = document.createElement('p');
    pickupText.className = 'text-xs text-indigo-700 font-medium mt-0.5 truncate';
    pickupText.textContent = `จุดรับคืน: ${item.pickup_location || '-'}`;

    titleWrap.appendChild(titleBtn);
    titleWrap.appendChild(subText);
    titleWrap.appendChild(pickupText);

    const statusBadge = document.createElement('span');
    statusBadge.className = `shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.className}`;
    statusBadge.textContent = badge.label;

    headerRow.appendChild(titleWrap);
    headerRow.appendChild(statusBadge);

    // Actions
    const actionsRow = document.createElement('div');
    actionsRow.className = 'flex flex-wrap items-center gap-2 pt-1';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = isClaimed
      ? 'flex-1 sm:flex-none px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-100 text-amber-800 hover:bg-amber-200 transition-colors'
      : 'flex-1 sm:flex-none px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors';
    toggleBtn.textContent = isClaimed ? 'เปลี่ยนเป็นรอรับคืน' : 'ทำเครื่องหมายว่าคืนแล้ว';
    toggleBtn.addEventListener('click', () => handleToggleStatus(item));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors';
    deleteBtn.textContent = 'ลบรายการ';
    deleteBtn.addEventListener('click', () => openDeleteConfirmModal(item));

    actionsRow.appendChild(toggleBtn);
    actionsRow.appendChild(deleteBtn);

    info.appendChild(headerRow);
    info.appendChild(actionsRow);

    row.appendChild(thumbBtn);
    row.appendChild(info);
    fragment.appendChild(row);
  });

  el.teacherItemsList.appendChild(fragment);
}

// ============================================================================
// Client-side Image Compression (HTML5 Canvas: maxWidth 800px, quality 0.7)
// ============================================================================

function compressImage(file, maxWidth = 800, quality = 0.7) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('ไฟล์ที่เลือกไม่ใช่รูปภาพ'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let targetWidth = img.naturalWidth || img.width;
      let targetHeight = img.naturalHeight || img.height;

      if (targetWidth > maxWidth) {
        const ratio = maxWidth / targetWidth;
        targetWidth = maxWidth;
        targetHeight = Math.round(targetHeight * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('ไม่สามารถประมวลผลรูปภาพผ่าน Canvas ได้'));
        return;
      }

      // White backdrop prevents transparent PNGs from turning black in JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('การบีบอัดรูปภาพล้มเหลว'));
            return;
          }
          resolve({
            blob,
            width: targetWidth,
            height: targetHeight
          });
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    };

    img.src = objectUrl;
  });
}

async function handleImageSelected(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  try {
    const result = await compressImage(file, 800, 0.7);
    state.compressedImageBlob = result.blob;

    const previewUrl = URL.createObjectURL(result.blob);
    el.itemImagePreview.onload = () => URL.revokeObjectURL(previewUrl);
    el.itemImagePreview.src = previewUrl;

    el.itemImageMeta.textContent = `บีบอัดแล้ว (${result.width}×${result.height}px) • ${formatBytes(file.size)} → ${formatBytes(result.blob.size)}`;
    el.imagePlaceholderBox.classList.add('hidden');
    el.imagePreviewBox.classList.remove('hidden');
  } catch (err) {
    console.error('Image compression error:', err);
    state.compressedImageBlob = null;
    el.itemImageInput.value = '';
    showToast(err.message || 'ไม่สามารถประมวลผลรูปภาพได้', 'error');
  }
}

function resetImagePicker() {
  state.compressedImageBlob = null;
  el.itemImageInput.value = '';
  el.itemImagePreview.removeAttribute('src');
  el.itemImageMeta.textContent = '';
  el.imagePreviewBox.classList.add('hidden');
  el.imagePlaceholderBox.classList.remove('hidden');
}

// ============================================================================
// Teacher CRUD Handlers
// ============================================================================

async function handleAddItem(e) {
  e.preventDefault();

  if (state.profile?.role !== 'teacher') {
    showToast('เฉพาะคุณครูเท่านั้นที่สามารถเพิ่มรายการได้', 'error');
    return;
  }

  const title = el.itemTitle.value.trim();
  const category = el.itemCategory.value;
  const foundDate = el.itemFoundDate.value;
  const foundLocation = el.itemFoundLocation.value.trim();
  const pickupLocation = el.itemPickupLocation.value.trim();

  if (!title || !category || !foundDate || !foundLocation || !pickupLocation) {
    showToast('กรุณากรอกข้อมูลให้ครบทุกช่อง', 'error');
    return;
  }

  if (!state.compressedImageBlob) {
    showToast('กรุณาเลือกรูปภาพหรือถ่ายรูปสิ่งของ', 'error');
    return;
  }

  showLoading('กำลังอัปโหลดรูปภาพและบันทึกข้อมูล...');

  // Tracked so the uploaded file can be removed if the DB insert fails
  let uploadedFileName = null;

  try {
    const fileName = `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;

    const { error: uploadError } = await supabaseClient.storage
      .from(STORAGE_BUCKET)
      .upload(fileName, state.compressedImageBlob, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) throw uploadError;
    uploadedFileName = fileName;

    const { data: publicUrlData } = supabaseClient.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(fileName);

    const imageUrl = publicUrlData?.publicUrl;
    if (!imageUrl) throw new Error('ไม่สามารถรับ Public URL ของรูปภาพได้');

    const { error: insertError } = await supabaseClient
      .from('items')
      .insert({
        title,
        category,
        found_location: foundLocation,
        found_date: foundDate,
        pickup_location: pickupLocation,
        image_url: imageUrl,
        status: 'available',
        created_by: state.user.id
      });

    if (insertError) throw insertError;

    el.formAddItem.reset();
    el.itemFoundDate.value = getTodayDateString();
    resetImagePicker();

    await loadItems(true);
    showToast('บันทึกรายการของที่พบเรียบร้อยแล้ว', 'success');
  } catch (err) {
    console.error('Add item error:', err);

    // Best-effort cleanup so a failed insert does not leave an orphan image
    if (uploadedFileName) {
      try {
        await supabaseClient.storage.from(STORAGE_BUCKET).remove([uploadedFileName]);
      } catch (cleanupErr) {
        console.warn('Image cleanup failed:', cleanupErr);
      }
    }

    showToast(`บันทึกข้อมูลไม่สำเร็จ: ${err.message}`, 'error');
  } finally {
    hideLoading();
  }
}

async function handleToggleStatus(item) {
  if (state.profile?.role !== 'teacher') return;

  const nextStatus = item.status === 'claimed' ? 'available' : 'claimed';
  const label = nextStatus === 'claimed' ? 'คืนแล้ว' : 'รอรับคืน';
  showLoading('กำลังอัปเดตสถานะ...');

  try {
    const { error } = await supabaseClient
      .from('items')
      .update({ status: nextStatus })
      .eq('id', item.id);

    if (error) throw error;

    await loadItems(true);
    showToast(`อัปเดตสถานะเป็น "${label}" แล้ว`, 'success');
  } catch (err) {
    console.error('Toggle status error:', err);
    showToast(`อัปเดตสถานะไม่สำเร็จ: ${err.message}`, 'error');
  } finally {
    hideLoading();
  }
}

function extractStoragePathFromUrl(url) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
}

async function handleConfirmDelete() {
  const item = state.pendingDeleteItem;
  if (!item || state.profile?.role !== 'teacher') {
    closeDeleteConfirmModal();
    return;
  }

  closeDeleteConfirmModal();
  showLoading('กำลังลบรายการ...');

  try {
    const { error } = await supabaseClient
      .from('items')
      .delete()
      .eq('id', item.id);

    if (error) throw error;

    // Best-effort cleanup of storage image
    const storagePath = extractStoragePathFromUrl(item.image_url);
    if (storagePath) {
      await supabaseClient.storage.from(STORAGE_BUCKET).remove([storagePath]).catch(() => {});
    }

    await loadItems(true);
    showToast('ลบรายการเรียบร้อยแล้ว', 'success');
  } catch (err) {
    console.error('Delete item error:', err);
    showToast(`ลบรายการไม่สำเร็จ: ${err.message}`, 'error');
  } finally {
    hideLoading();
  }
}

// ============================================================================
// Modals
// ============================================================================

function openDetailModal(item) {
  const badge = getStatusBadgeMeta(item.status);
  el.modalImage.src = item.image_url || './icons/icon-192.png';
  el.modalStatusBadge.textContent = badge.label;
  el.modalStatusBadge.className = `inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${badge.className}`;
  el.modalCategoryBadge.textContent = item.category || 'อื่น ๆ';
  el.modalTitle.textContent = item.title || '-';
  el.modalFoundLocation.textContent = item.found_location || '-';
  el.modalFoundDate.textContent = formatThaiDate(item.found_date);
  el.modalPickupLocation.textContent = item.pickup_location || '-';

  el.detailModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function closeDetailModal() {
  el.detailModal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function openDeleteConfirmModal(item) {
  state.pendingDeleteItem = item;
  el.confirmModalDesc.textContent = `คุณต้องการลบรายการ "${item.title}" ใช่หรือไม่? ข้อมูลจะถูกลบอย่างถาวร`;
  el.confirmModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function closeDeleteConfirmModal() {
  state.pendingDeleteItem = null;
  el.confirmModal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

// ============================================================================
// Teacher Self-Registration (protected by a server-side invite code)
// ============================================================================

function showTeacherRegisterStep(step) {
  const isStepOne = step === 1;
  el.formTeacherCode.classList.toggle('hidden', !isStepOne);
  el.formTeacherRegister.classList.toggle('hidden', isStepOne);
  el.teacherRegStepLabel.textContent = isStepOne
    ? 'ขั้นตอนที่ 1 จาก 2 — ยืนยันรหัสผ่านสำหรับครู'
    : 'ขั้นตอนที่ 2 จาก 2 — กรอกข้อมูลบัญชีครู';
}

function openTeacherRegisterModal() {
  state.teacherInviteCode = null;
  el.teacherRegCode.value = '';
  el.formTeacherRegister.reset();
  showTeacherRegisterStep(1);
  el.teacherRegisterModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  el.teacherRegCode.focus();
}

function closeTeacherRegisterModal() {
  el.teacherRegisterModal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
  el.teacherRegCode.value = '';
  el.teacherRegPassword.value = '';
  showTeacherRegisterStep(1);
}

async function registerTeacherProfile(code, identifier, fullName) {
  const { data, error } = await supabaseClient.rpc('register_teacher_profile', {
    p_code: code,
    p_identifier: identifier || null,
    p_full_name: fullName || null
  });

  if (error) throw error;
  return data;
}

async function handleTeacherCodeSubmit(e) {
  e.preventDefault();

  const code = el.teacherRegCode.value.trim();
  if (!code) {
    showToast('กรุณากรอกรหัสผ่านสำหรับครู', 'error');
    return;
  }

  showLoading('กำลังตรวจสอบรหัสผ่าน...');

  try {
    const { data, error } = await supabaseClient.rpc('verify_teacher_code', { p_code: code });
    if (error) throw error;

    if (data !== true) {
      el.teacherRegCode.value = '';
      el.teacherRegCode.focus();
      showToast('รหัสผ่านสำหรับครูไม่ถูกต้อง กรุณาตรวจสอบหรือติดต่อผู้ดูแลระบบ', 'error');
      return;
    }

    state.teacherInviteCode = code;
    el.teacherRegPassword.value = '';
    showTeacherRegisterStep(2);
    showToast('ยืนยันรหัสผ่านถูกต้อง กรอกข้อมูลบัญชีครูได้เลย', 'success');
    el.teacherRegId.focus();
  } catch (err) {
    console.error('Teacher code check error:', err);
    showToast(`ตรวจสอบรหัสผ่านไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

async function handleTeacherRegister(e) {
  e.preventDefault();

  if (!state.teacherInviteCode) {
    showTeacherRegisterStep(1);
    showToast('กรุณายืนยันรหัสผ่านสำหรับครูก่อน', 'error');
    return;
  }

  const identifierInput = el.teacherRegId.value.trim();
  const fullName = el.teacherRegName.value.trim();
  const emailInput = el.teacherRegEmail.value.trim();
  const password = el.teacherRegPassword.value;

  if (!identifierInput || !fullName) {
    showToast('กรุณากรอกชื่อผู้ใช้และชื่อ-นามสกุลครู', 'error');
    return;
  }
  if (password.length < 6) {
    showToast('รหัสผ่านบัญชีต้องมีอย่างน้อย 6 ตัวอักษร', 'error');
    return;
  }

  // A typed email wins; otherwise build <identifier>@<TEACHER_EMAIL_DOMAIN>
  // Normalize exactly like the login form does
  const normalizedInput = normalizeTeacherIdentifier(identifierInput);
  const normalizedEmail = emailInput ? normalizeTeacherIdentifier(emailInput) : '';

  let email = normalizedEmail;
  if (!email && normalizedInput.includes('@')) email = normalizedInput;

  let identifier = normalizedInput.includes('@')
    ? normalizedInput.split('@')[0]
    : normalizedInput;
  identifier = identifier.trim().toLowerCase();

  if (!/^[A-Za-z0-9._-]+$/.test(identifier)) {
    showToast('ชื่อผู้ใช้ครูใช้ได้เฉพาะอักษรอังกฤษ ตัวเลข จุด ขีดกลาง และขีดล่าง', 'error');
    return;
  }

  if (email) {
    email = email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง', 'error');
      return;
    }
  } else {
    email = `${identifier}@${TEACHER_EMAIL_DOMAIN}`;
  }

  showLoading('กำลังสมัครบัญชีครู...');

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          identifier,
          full_name: fullName,
          classroom: null,
          role: 'teacher'
        }
      }
    });

    if (error) throw error;
    if (!data.user) throw new Error('ไม่สามารถสร้างบัญชีผู้ใช้ได้');

    el.formTeacherRegister.reset();

    // No session means "Confirm email" is ON. Keep the invite code on this
    // device only; resolveSessionAndLoad() finishes the job after login.
    if (!data.session) {
      try {
        localStorage.setItem('pendingTeacherCode', state.teacherInviteCode);
      } catch (storageErr) {
        console.warn('Could not store pending teacher code:', storageErr);
      }
      closeTeacherRegisterModal();
      switchRoleTab('teacher');
      el.teacherLoginId.value = identifier;
      showToast('สมัครบัญชีครูสำเร็จ กรุณายืนยันอีเมลแล้วเข้าสู่ระบบ ระบบจะให้สิทธิ์ครูโดยอัตโนมัติ', 'success');
      return;
    }

    // Let the server grant the teacher role (RLS blocks a client-side change)
    await registerTeacherProfile(state.teacherInviteCode, identifier, fullName);
    state.teacherInviteCode = null;
    closeTeacherRegisterModal();

    await resolveSessionAndLoad(data.session);
    showToast('สมัครบัญชีครูสำเร็จ ยินดีต้อนรับ!', 'success');
  } catch (err) {
    console.error('Teacher register error:', err);
    showToast(translateAuthError(err), 'error');
  } finally {
    hideLoading();
  }
}

// ============================================================================
// PWA Service Worker & Install Prompt
// ============================================================================

function initPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    el.pwaInstallBanner.classList.remove('hidden');
  });

  el.btnPwaInstall.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    const { outcome } = await state.deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      el.pwaInstallBanner.classList.add('hidden');
    }
    state.deferredInstallPrompt = null;
  });

  // Show subtle iOS Safari A2HS guide if not already installed
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isIos && !isStandalone) {
    el.pwaInstallDesc.textContent = 'บน iOS: แตะปุ่มแชร์ (Share) แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"';
    el.btnPwaInstall.classList.add('hidden');
    el.pwaInstallBanner.classList.remove('hidden');
  }
}

// ============================================================================
// Event Listeners & Initialization
// ============================================================================

function bindEvents() {
  // Auth role & mode tabs
  el.tabRoleStudent.addEventListener('click', () => switchRoleTab('student'));
  el.tabRoleTeacher.addEventListener('click', () => switchRoleTab('teacher'));
  el.subtabStudentLogin.addEventListener('click', () => switchStudentSubTab('login'));
  el.subtabStudentRegister.addEventListener('click', () => switchStudentSubTab('register'));

  // Auth forms
  el.formStudentRegister.addEventListener('submit', handleStudentRegister);
  el.formStudentLogin.addEventListener('submit', handleStudentLogin);
  el.formTeacherLogin.addEventListener('submit', handleTeacherLogin);

  // Header actions
  el.btnLogout.addEventListener('click', handleLogout);
  el.btnRefresh.addEventListener('click', () => loadItems());

  // Student filters
  el.studentSearchInput.addEventListener('input', (e) => {
    state.studentFilters.search = e.target.value;
    renderStudentItems();
  });

  el.studentStatusFilter.addEventListener('change', (e) => {
    state.studentFilters.status = e.target.value;
    renderStudentItems();
  });

  el.studentCategoryChips.querySelectorAll('.category-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.studentFilters.category = chip.dataset.category;
      el.studentCategoryChips.querySelectorAll('.category-chip').forEach((btn) => {
        const active = btn.dataset.category === state.studentFilters.category;
        btn.className = active
          ? 'category-chip shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium bg-indigo-600 text-white transition-colors'
          : 'category-chip shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors';
      });
      renderStudentItems();
    });
  });

  // Teacher form & filters
  el.itemImageInput.addEventListener('change', handleImageSelected);
  el.formAddItem.addEventListener('submit', handleAddItem);

  el.teacherSearchInput.addEventListener('input', (e) => {
    state.teacherFilters.search = e.target.value;
    renderTeacherItems();
  });

  el.teacherStatusFilter.addEventListener('change', (e) => {
    state.teacherFilters.status = e.target.value;
    renderTeacherItems();
  });

  // Modals
  el.modalCloseBtn.addEventListener('click', closeDetailModal);
  el.detailModal.addEventListener('click', (e) => {
    if (e.target === el.detailModal) closeDetailModal();
  });

  el.confirmCancelBtn.addEventListener('click', closeDeleteConfirmModal);
  el.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);
  el.confirmModal.addEventListener('click', (e) => {
    if (e.target === el.confirmModal) closeDeleteConfirmModal();
  });

  // Teacher self-registration modal
  el.btnTeacherRegister.addEventListener('click', openTeacherRegisterModal);
  el.teacherRegClose.addEventListener('click', closeTeacherRegisterModal);
  el.teacherRegisterModal.addEventListener('click', (e) => {
    if (e.target === el.teacherRegisterModal) closeTeacherRegisterModal();
  });
  el.formTeacherCode.addEventListener('submit', handleTeacherCodeSubmit);
  el.formTeacherRegister.addEventListener('submit', handleTeacherRegister);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDetailModal();
      closeDeleteConfirmModal();
      closeTeacherRegisterModal();
    }
  });
}

async function initApp() {
  bindEvents();
  initPWA();
  el.itemFoundDate.value = getTodayDateString();

  showLoading('กำลังตรวจสอบสถานะการเข้าสู่ระบบ...');
  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    await resolveSessionAndLoad(data.session);
  } catch (err) {
    console.error('Session init error:', err);
    showAuthView();
  } finally {
    hideLoading();
  }

  // Keep state synced on token refresh or external sign-out
  supabaseClient.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      state.user = null;
      state.profile = null;
      state.items = [];
      showAuthView();
    }
  });
}

document.addEventListener('DOMContentLoaded', initApp);
