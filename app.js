// ============================================================================
// FINDU (School Lost & Found) — Main Application Logic
// ============================================================================

const SUPABASE_URL = 'https://qoxikwuabozvnaodyzwy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_4FPYj4n3BsP-iPfR610VmA_RJ7abBRc';
const ITEM_BUCKET = 'item-images';
const PEOPLE_BUCKET = 'people-images';
// Single source of truth for the teacher mailbox domain. Sign-up and login
// must always use the same value, otherwise new teachers cannot log in.
const TEACHER_EMAIL_DOMAIN = 'school.local';
const DEFAULT_ITEM_IMAGE = './icons/icon-192.png';

// ----------------------------------------------------------------------------
// Fatal error screen (e.g. the Supabase CDN script failed to load)
// ----------------------------------------------------------------------------

function renderFatalError(detail) {
  const paint = () => {
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[100] flex items-center justify-center bg-brand-900/70 backdrop-blur-sm p-4';

    const card = document.createElement('div');
    card.className = 'bg-white rounded-3xl shadow-xl w-full max-w-sm p-6 text-center';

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
    retry.className = 'mt-5 w-full py-2.5 px-4 rounded-2xl brand-gradient text-white font-semibold text-sm transition-colors';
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
  profiles: [],
  visibleStudents: [],
  selectedProfileIds: new Set(),
  currentView: 'items',
  studentFilters: {
    search: '',
    category: 'all',
    status: 'all'
  },
  teacherFilters: {
    search: '',
    status: 'all'
  },
  manageFilters: {
    search: '',
    grad: 'all'
  },
  reportFilters: {
    year: '',
    status: 'all'
  },
  reportPage: 1,
  pendingPromote: null,
  editingClassroomId: null,
  resettingPasswordId: null,
  itemImageBlob: null,
  reporterPhotoBlob: null,
  receiverPhotoBlob: null,
  pendingReturnItem: null,
  pendingConfirmAction: null,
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
  btnNavStudents: document.getElementById('btn-nav-students'),
  btnNavStudentsLabel: document.getElementById('btn-nav-students-label'),
  btnNavReport: document.getElementById('btn-nav-report'),
  btnNavReportLabel: document.getElementById('btn-nav-report-label'),
  btnRefresh: document.getElementById('btn-refresh'),
  btnLogout: document.getElementById('btn-logout'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  btnThemeToggleAuth: document.getElementById('btn-theme-toggle-auth'),
  btnInstallApp: document.getElementById('btn-install-app'),
  installGuideModal: document.getElementById('install-guide-modal'),
  installGuideTitle: document.getElementById('install-guide-title'),
  installGuideDesc: document.getElementById('install-guide-desc'),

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
  itemReporterName: document.getElementById('item-reporter-name'),
  itemImageInput: document.getElementById('item-image-input'),
  imagePlaceholderBox: document.getElementById('image-placeholder-box'),
  imagePreviewBox: document.getElementById('image-preview-box'),
  itemImagePreview: document.getElementById('item-image-preview'),
  itemImageMeta: document.getElementById('item-image-meta'),
  reporterImageInput: document.getElementById('reporter-image-input'),
  reporterPlaceholderBox: document.getElementById('reporter-placeholder-box'),
  reporterPreviewBox: document.getElementById('reporter-preview-box'),
  reporterImagePreview: document.getElementById('reporter-image-preview'),
  reporterImageMeta: document.getElementById('reporter-image-meta'),

  teacherItemCount: document.getElementById('teacher-item-count'),
  teacherSearchInput: document.getElementById('teacher-search-input'),
  teacherStatusFilter: document.getElementById('teacher-status-filter'),
  teacherItemsList: document.getElementById('teacher-items-list'),
  teacherEmptyState: document.getElementById('teacher-empty-state'),

  manageView: document.getElementById('manage-view'),
  btnManageBack: document.getElementById('btn-manage-back'),
  manageCount: document.getElementById('manage-count'),
  manageModeNote: document.getElementById('manage-mode-note'),
  manageSearchInput: document.getElementById('manage-search-input'),
  manageGradFilter: document.getElementById('manage-grad-filter'),
  manageBulkBar: document.getElementById('manage-bulk-bar'),
  manageSelectAll: document.getElementById('manage-select-all'),
  manageDeleteSelected: document.getElementById('manage-delete-selected'),
  manageDeleteFiltered: document.getElementById('manage-delete-filtered'),
  manageProfilesList: document.getElementById('manage-profiles-list'),
  manageEmptyState: document.getElementById('manage-empty-state'),
  managePromoteBar: document.getElementById('manage-promote-bar'),
  managePromoteHint: document.getElementById('manage-promote-hint'),
  managePromoteBtn: document.getElementById('manage-promote-btn'),

  reportView: document.getElementById('report-view'),
  btnReportBack: document.getElementById('btn-report-back'),
  reportSubtitle: document.getElementById('report-subtitle'),
  reportYearFilter: document.getElementById('report-year-filter'),
  reportStatusFilter: document.getElementById('report-status-filter'),
  reportStatTotal: document.getElementById('report-stat-total'),
  reportStatClaimed: document.getElementById('report-stat-claimed'),
  reportStatAvailable: document.getElementById('report-stat-available'),
  reportTableTitle: document.getElementById('report-table-title'),
  reportTableBody: document.getElementById('report-table-body'),
  reportPrevBtn: document.getElementById('report-prev-btn'),
  reportNextBtn: document.getElementById('report-next-btn'),
  reportPageInfo: document.getElementById('report-page-info'),
  reportPrintArea: document.getElementById('report-print-area'),
  btnReportExcel: document.getElementById('btn-report-excel'),
  btnReportPrint: document.getElementById('btn-report-print'),

  detailModal: document.getElementById('detail-modal'),
  modalCloseBtn: document.getElementById('modal-close-btn'),
  modalImage: document.getElementById('modal-image'),
  modalSeqBadge: document.getElementById('modal-seq-badge'),
  modalStatusBadge: document.getElementById('modal-status-badge'),
  modalCategoryBadge: document.getElementById('modal-category-badge'),
  modalTitle: document.getElementById('modal-title'),
  modalFoundLocation: document.getElementById('modal-found-location'),
  modalFoundDate: document.getElementById('modal-found-date'),
  modalPickupLocation: document.getElementById('modal-pickup-location'),
  modalReporterName: document.getElementById('modal-reporter-name'),
  modalReporterPhotoBtn: document.getElementById('modal-reporter-photo-btn'),
  modalReceiverBlock: document.getElementById('modal-receiver-block'),
  modalReceiverName: document.getElementById('modal-receiver-name'),
  modalReceiverPhotoBtn: document.getElementById('modal-receiver-photo-btn'),

  photoModal: document.getElementById('photo-modal'),
  photoModalClose: document.getElementById('photo-modal-close'),
  photoModalImg: document.getElementById('photo-modal-img'),
  photoModalCaption: document.getElementById('photo-modal-caption'),

  returnModal: document.getElementById('return-modal'),
  returnModalTitle: document.getElementById('return-modal-title'),
  returnItemLabel: document.getElementById('return-item-label'),
  returnCloseBtn: document.getElementById('return-close-btn'),
  formReturnItem: document.getElementById('form-return-item'),
  returnReceiverName: document.getElementById('return-receiver-name'),
  returnDateInput: document.getElementById('return-date-input'),
  returnReceiverImageInput: document.getElementById('return-receiver-image-input'),
  returnReceiverPlaceholderBox: document.getElementById('return-receiver-placeholder-box'),
  returnReceiverPreviewBox: document.getElementById('return-receiver-preview-box'),
  returnReceiverImagePreview: document.getElementById('return-receiver-image-preview'),
  returnReceiverImageMeta: document.getElementById('return-receiver-image-meta'),
  returnCancelBtn: document.getElementById('return-cancel-btn'),

  confirmModal: document.getElementById('confirm-modal'),
  confirmModalTitle: document.getElementById('confirm-modal-title'),
  confirmModalDesc: document.getElementById('confirm-modal-desc'),
  confirmCancelBtn: document.getElementById('confirm-cancel-btn'),
  confirmDeleteBtn: document.getElementById('confirm-delete-btn'),

  promoteModal: document.getElementById('promote-modal'),
  promoteModalTitle: document.getElementById('promote-modal-title'),
  promoteModalDesc: document.getElementById('promote-modal-desc'),
  promoteCancelBtn: document.getElementById('promote-cancel-btn'),
  promoteModalConfirmBtn: document.getElementById('promote-confirm-btn'),

  editClassroomModal: document.getElementById('edit-classroom-modal'),
  formEditClassroom: document.getElementById('form-edit-classroom'),
  editClassroomName: document.getElementById('edit-classroom-name'),
  editClassroomInput: document.getElementById('edit-classroom-input'),
  editClassroomError: document.getElementById('edit-classroom-error'),
  editClassroomCancel: document.getElementById('edit-classroom-cancel'),

  resetPasswordModal: document.getElementById('reset-password-modal'),
  formResetPassword: document.getElementById('form-reset-password'),
  resetPasswordName: document.getElementById('reset-password-name'),
  resetPasswordInput: document.getElementById('reset-password-input'),
  resetPasswordError: document.getElementById('reset-password-error'),
  resetPasswordCancel: document.getElementById('reset-password-cancel'),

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
// Role Helpers
// ============================================================================

function currentRole() {
  return state.profile?.role || 'student';
}

function isAdmin() {
  return currentRole() === 'admin';
}

function isStaff() {
  return currentRole() === 'staff' || currentRole() === 'admin';
}

function canManageItems() {
  return currentRole() === 'teacher' || isStaff();
}

function roleLabel(role) {
  const map = {
    admin: 'ผู้ดูแลระบบ',
    staff: 'ทีมงาน FINDU',
    teacher: 'คุณครู',
    student: 'นักเรียน'
  };
  return map[role] || 'นักเรียน';
}

function roleBadgeClass(role) {
  const map = {
    admin: 'bg-brand-700 text-white',
    staff: 'bg-amber-400 text-amber-950',
    teacher: 'bg-brand-100 text-brand-700',
    student: 'bg-sky-100 text-sky-700'
  };
  return map[role] || map.student;
}

function formatSeq(itemNo) {
  if (itemNo === null || itemNo === undefined) return '';
  return `#${String(itemNo).padStart(3, '0')}`;
}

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
    info: 'bg-brand-800 text-white shadow-brand-200'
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
  if (msg.includes('password_too_short')) {
    return 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
  }
  if (msg.includes('invalid_grade')) {
    return 'ระดับชั้นไม่ถูกต้อง กรุณาเลือกใหม่';
  }
  if (msg.includes('user_not_found')) {
    return 'ไม่พบบัญชีผู้ใช้นี้ในระบบ';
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
  if (msg.includes('not_allowed') || msg.includes('row-level security')) {
    return 'คุณไม่มีสิทธิ์ทำรายการนี้';
  }
  if (msg.includes('does not exist') || msg.includes('could not find the function') || msg.includes('schema cache')) {
    return 'ฐานข้อมูลยังไม่เป็นเวอร์ชันล่าสุด กรุณารันไฟล์ supabase-rls.sql ใน Supabase SQL Editor ก่อน';
  }
  if (msg.includes('bucket not found')) {
    return 'ไม่พบ bucket รูปภาพ กรุณารันไฟล์ supabase-rls.sql ใน Supabase SQL Editor ก่อน';
  }
  return error?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ';
}

// ============================================================================
// View Routing & Auth Tabs
// ============================================================================

function switchRoleTab(role) {
  const isStudent = role === 'student';

  const tabBase = 'py-2.5 px-3 rounded-xl text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-1';

  el.tabRoleStudent.className = isStudent
    ? `${tabBase} bg-white text-brand-700 shadow-sm`
    : `${tabBase} text-slate-600 hover:text-brand-700`;

  el.tabRoleTeacher.className = !isStudent
    ? `${tabBase} bg-white text-brand-700 shadow-sm`
    : `${tabBase} text-slate-600 hover:text-brand-700`;

  el.tabRoleStudent.setAttribute('aria-selected', String(isStudent));
  el.tabRoleTeacher.setAttribute('aria-selected', String(!isStudent));

  el.studentAuthPanel.classList.toggle('hidden', !isStudent);
  el.teacherAuthPanel.classList.toggle('hidden', isStudent);
}

function switchStudentSubTab(mode) {
  const isLogin = mode === 'login';

  const subtabBase = 'flex-1 pb-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-inset';

  el.subtabStudentLogin.className = isLogin
    ? `${subtabBase} border-b-2 border-brand-600 text-brand-700`
    : `${subtabBase} border-b-2 border-transparent text-slate-500 hover:text-brand-700`;

  el.subtabStudentRegister.className = !isLogin
    ? `${subtabBase} border-b-2 border-brand-600 text-brand-700`
    : `${subtabBase} border-b-2 border-transparent text-slate-500 hover:text-brand-700`;

  el.subtabStudentLogin.setAttribute('aria-selected', String(isLogin));
  el.subtabStudentRegister.setAttribute('aria-selected', String(!isLogin));

  el.formStudentLogin.classList.toggle('hidden', !isLogin);
  el.formStudentRegister.classList.toggle('hidden', isLogin);
}

function showAuthView() {
  el.appHeader.classList.add('hidden');
  el.studentView.classList.add('hidden');
  el.teacherView.classList.add('hidden');
  el.manageView.classList.add('hidden');
  el.reportView.classList.add('hidden');
  el.authView.classList.remove('hidden');
}

function showDashboardForRole(profile) {
  el.authView.classList.add('hidden');
  el.appHeader.classList.remove('hidden');

  const role = profile.role || 'student';
  const manager = role === 'teacher' || role === 'staff' || role === 'admin';

  el.headerRoleBadge.textContent = roleLabel(role);
  el.headerRoleBadge.className = `inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${roleBadgeClass(role)}`;

  if (manager) {
    el.headerUserInfo.textContent = profile.full_name || profile.identifier || 'ผู้ใช้งาน';
    el.studentView.classList.add('hidden');
    el.manageView.classList.add('hidden');
    el.reportView.classList.add('hidden');
    el.teacherView.classList.remove('hidden');
    el.btnNavStudents.classList.remove('hidden');
    el.btnNavStudentsLabel.textContent = 'นักเรียน';
    el.btnNavReport.classList.remove('hidden');
    el.btnNavReportLabel.textContent = 'สรุปรายปี';
    state.currentView = 'items';
  } else {
    const roomPart = profile.classroom ? ` • ${profile.classroom}` : '';
    const idPart = profile.identifier ? ` (${profile.identifier})` : '';
    el.headerUserInfo.textContent = `${profile.full_name || 'นักเรียน'}${idPart}${roomPart}`;
    el.teacherView.classList.add('hidden');
    el.manageView.classList.add('hidden');
    el.reportView.classList.add('hidden');
    el.studentView.classList.remove('hidden');
    el.btnNavStudents.classList.add('hidden');
    el.btnNavReport.classList.add('hidden');
    state.currentView = 'items';
  }
}

function switchMainView(view) {
  if (!canManageItems()) return;

  if (view === 'students') {
    state.currentView = 'students';
    el.teacherView.classList.add('hidden');
    el.reportView.classList.add('hidden');
    el.manageView.classList.remove('hidden');
    el.btnNavStudentsLabel.textContent = 'ของหาย';
    el.btnNavReportLabel.textContent = 'สรุปรายปี';
    renderManageNote();
    loadProfiles();
  } else if (view === 'report') {
    state.currentView = 'report';
    el.teacherView.classList.add('hidden');
    el.manageView.classList.add('hidden');
    el.reportView.classList.remove('hidden');
    el.btnNavStudentsLabel.textContent = 'นักเรียน';
    el.btnNavReportLabel.textContent = 'ของหาย';
    state.reportFilters.status = el.reportStatusFilter.value;
    // Always reload fresh items and creator names when the report opens
    renderReport();
    loadItems(true)
      .then(() => loadProfiles(true))
      .then(() => {
        if (state.currentView === 'report') renderReport();
      });
  } else {
    state.currentView = 'items';
    el.manageView.classList.add('hidden');
    el.reportView.classList.add('hidden');
    el.teacherView.classList.remove('hidden');
    el.btnNavStudentsLabel.textContent = 'นักเรียน';
    el.btnNavReportLabel.textContent = 'สรุปรายปี';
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
    email = `${identifierInput}@mpnsch.info`;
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

  const email = identifier.includes('@') ? identifier : `${identifier}@mpnsch.info`;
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
    state.profiles = [];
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

const ITEM_COLUMNS = 'id, item_no, title, category, found_location, found_date, pickup_location, image_url, status, created_by, created_at, reporter_name, reporter_photo_url, receiver_name, receiver_photo_url, returned_date';

async function loadItems(silent = false) {
  if (!silent) showLoading('กำลังโหลดรายการสิ่งของ...');
  try {
    const { data, error } = await supabaseClient
      .from('items')
      .select(ITEM_COLUMNS)
      .order('item_no', { ascending: false, nullsFirst: false });

    if (error) throw error;
    state.items = data || [];

    if (canManageItems()) {
      renderTeacherItems();
    } else {
      renderStudentItems();
    }
  } catch (err) {
    console.error('Load items error:', err);
    showToast(`โหลดรายการไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    if (!silent) hideLoading();
  }
}

function matchesItemSearch(item, query) {
  if (!query) return true;
  const seq = formatSeq(item.item_no).toLowerCase();
  const title = (item.title || '').toLowerCase();
  const seqDigits = seq.replace('#', '');
  return title.includes(query) || seq.includes(query) || (seqDigits && query.replace('#', '') === seqDigits);
}

// ---------------- Student Dashboard (Read-only) ----------------

function createPhotoButton(label, url, caption, extraClass = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl bg-brand-50 text-brand-700 text-[10px] sm:text-[11px] font-semibold border border-brand-100 hover:bg-brand-100 transition-colors ${extraClass}`;
  btn.textContent = label;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPhotoModal(url, caption);
  });
  return btn;
}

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
    const matchesSearch = matchesItemSearch(item, searchQ);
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
    const seqText = formatSeq(item.item_no);

    const card = document.createElement('article');
    card.className = 'group bg-white rounded-3xl border border-brand-100 overflow-hidden shadow-sm shadow-brand-100/50 hover:shadow-md hover:border-brand-300 transition-all cursor-pointer flex flex-col';
    card.addEventListener('click', () => openDetailModal(item));

    // Image box
    const imgWrap = document.createElement('div');
    imgWrap.className = 'relative aspect-[4/3] bg-brand-50 overflow-hidden';

    const img = document.createElement('img');
    img.src = item.image_url || DEFAULT_ITEM_IMAGE;
    img.alt = item.title || 'สิ่งของที่พบ';
    img.loading = 'lazy';
    img.className = 'w-full h-full object-cover group-hover:scale-105 transition-transform duration-300';
    imgWrap.appendChild(img);

    if (seqText) {
      const seqPill = document.createElement('span');
      seqPill.className = 'absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-brand-700 text-white shadow-sm';
      seqPill.textContent = seqText;
      imgWrap.appendChild(seqPill);
    }

    const statusPill = document.createElement('span');
    statusPill.className = `absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold shadow-sm ${badge.className}`;
    statusPill.textContent = badge.label;
    imgWrap.appendChild(statusPill);

    // Body
    const body = document.createElement('div');
    body.className = 'p-3 flex-1 flex flex-col justify-between gap-2';

    const topGroup = document.createElement('div');

    const catTag = document.createElement('span');
    catTag.className = 'inline-block text-[10px] font-medium text-brand-600 bg-brand-50 px-2 py-0.5 rounded-lg mb-1';
    catTag.textContent = item.category || 'อื่น ๆ';

    const titleEl = document.createElement('h3');
    titleEl.className = 'text-xs sm:text-sm font-bold text-brand-900 line-clamp-2 leading-snug';
    titleEl.textContent = item.title;

    topGroup.appendChild(catTag);
    topGroup.appendChild(titleEl);

    const meta = document.createElement('div');
    meta.className = 'text-[11px] text-slate-500 space-y-0.5 pt-1 border-t border-brand-50';

    const locP = document.createElement('p');
    locP.className = 'truncate';
    locP.textContent = `📍 ${item.found_location || '-'}`;

    const dateP = document.createElement('p');
    dateP.textContent = `📅 ${formatThaiDate(item.found_date)}`;

    meta.appendChild(locP);
    meta.appendChild(dateP);

    body.appendChild(topGroup);
    body.appendChild(meta);

    // Photo buttons for reporter / receiver
    const photoRow = document.createElement('div');
    photoRow.className = 'flex flex-wrap gap-1.5 pt-1';
    if (item.reporter_photo_url) {
      photoRow.appendChild(
        createPhotoButton('📷 รูปผู้แจ้ง', item.reporter_photo_url, `รูปผู้แจ้ง: ${item.reporter_name || item.title}`)
      );
    }
    if (item.receiver_photo_url) {
      photoRow.appendChild(
        createPhotoButton('📷 รูปผู้รับคืน', item.receiver_photo_url, `รูปผู้รับคืน: ${item.receiver_name || item.title}`)
      );
    }
    if (photoRow.childElementCount > 0) {
      body.appendChild(photoRow);
    }

    card.appendChild(imgWrap);
    card.appendChild(body);
    fragment.appendChild(card);
  });

  el.studentItemsGrid.appendChild(fragment);
}

// ---------------- Manager Dashboard (add / return / delete) ----------------

function renderTeacherItems() {
  const searchQ = state.teacherFilters.search.trim().toLowerCase();
  const statusQ = state.teacherFilters.status;

  const filtered = state.items.filter((item) => {
    const matchesSearch = matchesItemSearch(item, searchQ);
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
    const seqText = formatSeq(item.item_no);

    const row = document.createElement('div');
    row.className = 'flex flex-col sm:flex-row gap-3 p-3 rounded-2xl border border-brand-100 bg-brand-50/40 hover:bg-white transition-colors';

    // Thumbnail with sequence pill
    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'relative w-full sm:w-24 h-40 sm:h-24 rounded-2xl overflow-hidden bg-brand-100 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400';
    thumbBtn.addEventListener('click', () => openDetailModal(item));

    const img = document.createElement('img');
    img.src = item.image_url || DEFAULT_ITEM_IMAGE;
    img.alt = item.title || 'สิ่งของที่พบ';
    img.loading = 'lazy';
    img.className = 'w-full h-full object-cover';
    thumbBtn.appendChild(img);

    if (seqText) {
      const seqPill = document.createElement('span');
      seqPill.className = 'absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-lg text-[10px] font-bold bg-brand-700 text-white shadow-sm';
      seqPill.textContent = seqText;
      thumbBtn.appendChild(seqPill);
    }

    // Info
    const info = document.createElement('div');
    info.className = 'flex-1 min-w-0 flex flex-col justify-between gap-2';

    const headerRow = document.createElement('div');
    headerRow.className = 'flex items-start justify-between gap-2';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'min-w-0';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'text-left text-sm font-bold text-brand-900 hover:text-brand-600 truncate block w-full';
    titleBtn.textContent = item.title;
    titleBtn.addEventListener('click', () => openDetailModal(item));

    const subText = document.createElement('p');
    subText.className = 'text-xs text-slate-500 mt-0.5 truncate';
    subText.textContent = `${item.category || '-'} • พบที่ ${item.found_location || '-'} (${formatThaiDate(item.found_date)})`;

    const pickupText = document.createElement('p');
    pickupText.className = 'text-xs text-brand-700 font-medium mt-0.5 truncate';
    pickupText.textContent = `จุดรับคืน: ${item.pickup_location || '-'}`;

    const reporterText = document.createElement('p');
    reporterText.className = 'text-xs text-slate-600 mt-0.5 truncate';
    reporterText.textContent = `ผู้แจ้ง: ${item.reporter_name || '-'}${isClaimed && item.receiver_name ? ` • ผู้รับคืน: ${item.receiver_name}` : ''}`;

    titleWrap.appendChild(titleBtn);
    titleWrap.appendChild(subText);
    titleWrap.appendChild(pickupText);
    titleWrap.appendChild(reporterText);

    const statusBadge = document.createElement('span');
    statusBadge.className = `shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.className}`;
    statusBadge.textContent = badge.label;

    headerRow.appendChild(titleWrap);
    headerRow.appendChild(statusBadge);

    // Actions
    const actionsRow = document.createElement('div');
    actionsRow.className = 'flex flex-wrap items-center gap-2 pt-1';

    if (!isClaimed) {
      const returnBtn = document.createElement('button');
      returnBtn.type = 'button';
      returnBtn.className = 'flex-1 sm:flex-none px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors';
      returnBtn.textContent = 'ส่งคืนของ';
      returnBtn.addEventListener('click', () => openReturnModal(item));
      actionsRow.appendChild(returnBtn);
    } else {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'flex-1 sm:flex-none px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-100 text-amber-800 hover:bg-amber-200 transition-colors';
      editBtn.textContent = 'แก้ไขผู้รับคืน';
      editBtn.addEventListener('click', () => openReturnModal(item));
      actionsRow.appendChild(editBtn);

      const revertBtn = document.createElement('button');
      revertBtn.type = 'button';
      revertBtn.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors';
      revertBtn.textContent = 'ย้อนกลับเป็นรอรับคืน';
      revertBtn.addEventListener('click', () => handleRevertToAvailable(item));
      actionsRow.appendChild(revertBtn);
    }

    if (item.reporter_photo_url) {
      actionsRow.appendChild(
        createPhotoButton('📷 รูปผู้แจ้ง', item.reporter_photo_url, `รูปผู้แจ้ง: ${item.reporter_name || item.title}`)
      );
    }
    if (item.receiver_photo_url) {
      actionsRow.appendChild(
        createPhotoButton('📷 รูปผู้รับคืน', item.receiver_photo_url, `รูปผู้รับคืน: ${item.receiver_name || item.title}`)
      );
    }

    if (isStaff()) {
      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors';
      deleteBtn.textContent = 'ลบรายการ';
      deleteBtn.addEventListener('click', () => openDeleteConfirmModal(item));
      actionsRow.appendChild(deleteBtn);
    }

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

// Image pickers (item photo, reporter photo, receiver photo)
const pickers = {
  item: {
    input: el.itemImageInput,
    preview: el.itemImagePreview,
    meta: el.itemImageMeta,
    placeholderBox: el.imagePlaceholderBox,
    previewBox: el.imagePreviewBox,
    stateKey: 'itemImageBlob',
    maxWidth: 800
  },
  reporter: {
    input: el.reporterImageInput,
    preview: el.reporterImagePreview,
    meta: el.reporterImageMeta,
    placeholderBox: el.reporterPlaceholderBox,
    previewBox: el.reporterPreviewBox,
    stateKey: 'reporterPhotoBlob',
    maxWidth: 600
  },
  receiver: {
    input: el.returnReceiverImageInput,
    preview: el.returnReceiverImagePreview,
    meta: el.returnReceiverImageMeta,
    placeholderBox: el.returnReceiverPlaceholderBox,
    previewBox: el.returnReceiverPreviewBox,
    stateKey: 'receiverPhotoBlob',
    maxWidth: 600
  }
};

function setupImagePicker(cfg) {
  cfg.input.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const result = await compressImage(file, cfg.maxWidth, 0.7);
      state[cfg.stateKey] = result.blob;

      const previewUrl = URL.createObjectURL(result.blob);
      cfg.preview.onload = () => URL.revokeObjectURL(previewUrl);
      cfg.preview.src = previewUrl;

      cfg.meta.textContent = `บีบอัดแล้ว (${result.width}×${result.height}px) • ${formatBytes(file.size)} → ${formatBytes(result.blob.size)}`;
      cfg.placeholderBox.classList.add('hidden');
      cfg.previewBox.classList.remove('hidden');
    } catch (err) {
      console.error('Image compression error:', err);
      state[cfg.stateKey] = null;
      cfg.input.value = '';
      showToast(err.message || 'ไม่สามารถประมวลผลรูปภาพได้', 'error');
    }
  });
}

function resetImagePicker(cfg) {
  state[cfg.stateKey] = null;
  cfg.input.value = '';
  cfg.preview.removeAttribute('src');
  cfg.meta.textContent = '';
  cfg.previewBox.classList.add('hidden');
  cfg.placeholderBox.classList.remove('hidden');
}

// ============================================================================
// Storage Helpers
// ============================================================================

async function uploadImage(bucket, prefix, blob) {
  const fileName = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;

  const { error: uploadError } = await supabaseClient.storage
    .from(bucket)
    .upload(fileName, blob, {
      contentType: 'image/jpeg',
      cacheControl: '3600',
      upsert: false
    });

  if (uploadError) throw uploadError;

  const { data: publicUrlData } = supabaseClient.storage.from(bucket).getPublicUrl(fileName);
  const publicUrl = publicUrlData?.publicUrl;
  if (!publicUrl) throw new Error('ไม่สามารถรับ Public URL ของรูปภาพได้');

  return { url: publicUrl, path: fileName };
}

function extractStoragePathFromUrl(url, bucket) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
}

async function removeStorageFile(bucket, url) {
  const path = extractStoragePathFromUrl(url, bucket);
  if (!path) return;
  try {
    await supabaseClient.storage.from(bucket).remove([path]);
  } catch (cleanupErr) {
    console.warn('Storage cleanup failed:', cleanupErr);
  }
}

async function cleanupUploads(uploads) {
  for (const upload of uploads) {
    try {
      await supabaseClient.storage.from(upload.bucket).remove([upload.path]);
    } catch (cleanupErr) {
      console.warn('Upload cleanup failed:', cleanupErr);
    }
  }
}

// ============================================================================
// Item CRUD Handlers
// ============================================================================

async function handleAddItem(e) {
  e.preventDefault();

  if (!canManageItems()) {
    showToast('เฉพาะคุณครูและทีมงาน FINDU เท่านั้นที่สามารถเพิ่มรายการได้', 'error');
    return;
  }

  const title = el.itemTitle.value.trim();
  const category = el.itemCategory.value;
  const foundDate = el.itemFoundDate.value;
  const foundLocation = el.itemFoundLocation.value.trim();
  const pickupLocation = el.itemPickupLocation.value.trim();
  const reporterName = el.itemReporterName.value.trim();

  if (!title || !category || !foundDate || !foundLocation || !pickupLocation || !reporterName) {
    showToast('กรุณากรอกข้อมูลให้ครบทุกช่อง รวมถึงชื่อผู้แจ้งของหาย', 'error');
    return;
  }

  if (!state.itemImageBlob) {
    showToast('กรุณาเลือกรูปภาพหรือถ่ายรูปสิ่งของ', 'error');
    return;
  }

  showLoading('กำลังอัปโหลดรูปภาพและบันทึกข้อมูล...');

  // Tracked so uploaded files can be removed if the DB insert fails
  const uploads = [];

  try {
    const itemUpload = await uploadImage(ITEM_BUCKET, 'item', state.itemImageBlob);
    uploads.push({ bucket: ITEM_BUCKET, path: itemUpload.path });

    let reporterPhotoUrl = null;
    if (state.reporterPhotoBlob) {
      const reporterUpload = await uploadImage(PEOPLE_BUCKET, 'reporter', state.reporterPhotoBlob);
      uploads.push({ bucket: PEOPLE_BUCKET, path: reporterUpload.path });
      reporterPhotoUrl = reporterUpload.url;
    }

    const { error: insertError } = await supabaseClient
      .from('items')
      .insert({
        title,
        category,
        found_location: foundLocation,
        found_date: foundDate,
        pickup_location: pickupLocation,
        image_url: itemUpload.url,
        reporter_name: reporterName,
        reporter_photo_url: reporterPhotoUrl,
        status: 'available',
        created_by: state.user.id
      });

    if (insertError) throw insertError;

    el.formAddItem.reset();
    el.itemFoundDate.value = getTodayDateString();
    resetImagePicker(pickers.item);
    resetImagePicker(pickers.reporter);

    await loadItems(true);
    showToast('บันทึกรายการของที่พบเรียบร้อยแล้ว', 'success');
  } catch (err) {
    console.error('Add item error:', err);

    // Best-effort cleanup so a failed insert does not leave orphan images
    await cleanupUploads(uploads);

    showToast(`บันทึกข้อมูลไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

function openDeleteConfirmModal(item) {
  if (!isStaff()) {
    showToast('เฉพาะทีมงาน FINDU เท่านั้นที่ลบรายการของได้', 'error');
    return;
  }
  openConfirmModal({
    title: 'ยืนยันการลบรายการ',
    desc: `คุณต้องการลบรายการ "${item.title}" ใช่หรือไม่? ข้อมูลจะถูกลบอย่างถาวร`,
    buttonLabel: 'ลบรายการ',
    action: () => deleteItem(item)
  });
}

async function deleteItem(item) {
  if (!isStaff()) return;
  showLoading('กำลังลบรายการ...');

  try {
    const { error } = await supabaseClient
      .from('items')
      .delete()
      .eq('id', item.id);

    if (error) throw error;

    // Best-effort cleanup of storage images (item + people photos)
    await removeStorageFile(ITEM_BUCKET, item.image_url);
    await removeStorageFile(PEOPLE_BUCKET, item.reporter_photo_url);
    await removeStorageFile(PEOPLE_BUCKET, item.receiver_photo_url);

    await loadItems(true);
    showToast('ลบรายการเรียบร้อยแล้ว', 'success');
  } catch (err) {
    console.error('Delete item error:', err);
    showToast(`ลบรายการไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

// ---------------- Return item modal ----------------

function openReturnModal(item) {
  if (!canManageItems()) {
    showToast('เฉพาะคุณครูและทีมงาน FINDU เท่านั้นที่จัดการส่งคืนได้', 'error');
    return;
  }

  state.pendingReturnItem = item;
  state.receiverPhotoBlob = null;

  const isEdit = item.status === 'claimed';
  el.returnModalTitle.textContent = isEdit ? 'แก้ไขข้อมูลผู้รับคืน' : 'ยืนยันการส่งคืน';
  const seq = formatSeq(item.item_no);
  el.returnItemLabel.textContent = `${seq ? seq + ' • ' : ''}${item.title || ''}`;
  el.returnReceiverName.value = item.receiver_name || '';
  el.returnDateInput.value = item.returned_date || (isEdit ? '' : getTodayDateString());

  // Reset the receiver photo picker
  state.receiverPhotoBlob = null;
  el.returnReceiverImageInput.value = '';
  el.returnReceiverImagePreview.removeAttribute('src');
  el.returnReceiverImageMeta.textContent = '';
  el.returnReceiverPlaceholderBox.classList.remove('hidden');
  el.returnReceiverPreviewBox.classList.add('hidden');

  // When editing a returned item that already has a receiver photo, show it
  if (isEdit && item.receiver_photo_url) {
    el.returnReceiverImagePreview.src = item.receiver_photo_url;
    el.returnReceiverImageMeta.textContent = 'รูปผู้รับคืนปัจจุบัน (เลือกรูปใหม่เพื่อเปลี่ยน)';
    el.returnReceiverPlaceholderBox.classList.add('hidden');
    el.returnReceiverPreviewBox.classList.remove('hidden');
  }

  el.returnModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  el.returnReceiverName.focus();
}

function closeReturnModal() {
  state.pendingReturnItem = null;
  state.receiverPhotoBlob = null;
  el.returnReceiverImageInput.value = '';
  el.returnReceiverImagePreview.removeAttribute('src');
  el.returnReceiverImageMeta.textContent = '';
  el.returnReceiverPlaceholderBox.classList.remove('hidden');
  el.returnReceiverPreviewBox.classList.add('hidden');
  el.returnModal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

async function handleReturnSubmit(e) {
  e.preventDefault();

  if (!canManageItems()) return;
  const item = state.pendingReturnItem;
  if (!item) return;

  const receiverName = el.returnReceiverName.value.trim();
  if (!receiverName) {
    showToast('กรุณากรอกชื่อผู้รับคืน', 'error');
    return;
  }

  const newBlob = state.receiverPhotoBlob;
  showLoading('กำลังบันทึกการส่งคืน...');

  let newUpload = null;

  try {
    let receiverPhotoUrl = item.receiver_photo_url || null;

    if (newBlob) {
      newUpload = await uploadImage(PEOPLE_BUCKET, 'receiver', newBlob);
      receiverPhotoUrl = newUpload.url;
    }

    const returnedDate = el.returnDateInput.value || null;

    const { error } = await supabaseClient
      .from('items')
      .update({
        status: 'claimed',
        receiver_name: receiverName,
        receiver_photo_url: receiverPhotoUrl,
        returned_date: returnedDate
      })
      .eq('id', item.id);

    if (error) throw error;

    // Replaced photo: remove the old file (best effort)
    if (newUpload && item.receiver_photo_url) {
      await removeStorageFile(PEOPLE_BUCKET, item.receiver_photo_url);
    }

    closeReturnModal();
    await loadItems(true);
    showToast(item.status === 'claimed' ? 'อัปเดตข้อมูลผู้รับคืนแล้ว' : 'บันทึกการส่งคืนเรียบร้อยแล้ว', 'success');
  } catch (err) {
    console.error('Return item error:', err);
    if (newUpload) {
      await cleanupUploads([{ bucket: PEOPLE_BUCKET, path: newUpload.path }]);
    }
    showToast(`บันทึกการส่งคืนไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

async function handleRevertToAvailable(item) {
  if (!canManageItems()) return;

  showLoading('กำลังอัปเดตสถานะ...');

  try {
    const { error } = await supabaseClient
      .from('items')
      .update({
        status: 'available',
        receiver_name: null,
        receiver_photo_url: null,
        returned_date: null
      })
      .eq('id', item.id);

    if (error) throw error;

    if (item.receiver_photo_url) {
      await removeStorageFile(PEOPLE_BUCKET, item.receiver_photo_url);
    }

    await loadItems(true);
    showToast('เปลี่ยนสถานะเป็น "รอรับคืน" แล้ว', 'success');
  } catch (err) {
    console.error('Revert status error:', err);
    showToast(`อัปเดตสถานะไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

// ============================================================================
// Manage Students & Roles (teacher view-only, staff/admin manage, admin roles)
// ============================================================================

// Grade level from the classroom column: "5/2" -> "5", "1/3" -> "1",
// "ม.5/2" -> "5", "6" -> "6". Returns null when no grade 1-6 is found.
function gradeLevelOf(classroom) {
  const s = String(classroom || '').toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  const m = s.match(/^(?:ม\.?|m\.?)?([1-6])(?:\/|$)/) || s.match(/^มัธยมศึกษาปีที่([1-6])(?:\/|$)/);
  return m ? m[1] : null;
}

// Next grade, same room number: "5/2" -> "6/2", "ม.5/2" -> "ม.6/2".
function promotedClassroom(classroom) {
  return String(classroom || '').replace(/\d+/, (digits) => String(Number(digits) + 1));
}

function renderManageNote() {
  let text = '';
  if (isAdmin()) {
    text = 'ผู้ดูแลระบบ: เปลี่ยนสิทธิ์ผู้ใช้ เลื่อนชั้นนักเรียน (ม.1–ม.5) แก้ชั้นปี/ห้อง เปลี่ยนรหัสผ่าน และลบบัญชีนักเรียนได้ (สิทธิ์ admin เปลี่ยนได้ใน SQL เท่านั้น)';
  } else if (isStaff()) {
    text = 'ทีมงาน FINDU: เลื่อนชั้นนักเรียน (ม.1–ม.5) แก้ชั้นปี/ห้อง เปลี่ยนรหัสผ่าน และลบบัญชีนักเรียนได้ ลบได้ทีละคนหรือลบทั้งหมดที่กรองอยู่ การลบจะลบทั้งโปรไฟล์และบัญชีเข้าสู่ระบบอย่างถาวร';
  } else {
    text = 'คุณครู: ดูรายชื่อและประวัติผู้แจ้ง–ผู้รับคืนได้อย่างเดียว ไม่สามารถลบหรือเปลี่ยนสิทธิ์ผู้ใช้ได้';
  }
  el.manageModeNote.textContent = text;
  el.manageModeNote.className = isStaff()
    ? 'mb-4 p-3.5 rounded-2xl bg-brand-50 border border-brand-100 text-xs text-brand-800 leading-relaxed'
    : 'mb-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-100 text-xs text-amber-800 leading-relaxed';
}

async function loadProfiles(silent = false) {
  if (!canManageItems()) return;
  if (!silent) showLoading('กำลังโหลดรายชื่อผู้ใช้...');

  try {
    const { data, error } = await supabaseClient
      .from('profiles')
      .select('id, identifier, full_name, classroom, role, created_at')
      .order('created_at', { ascending: true });

    if (error) throw error;

    state.profiles = data || [];
    // Keep only selections that still exist
    const validIds = new Set(state.profiles.map((p) => p.id));
    state.selectedProfileIds.forEach((id) => {
      if (!validIds.has(id)) state.selectedProfileIds.delete(id);
    });

    renderProfiles();
  } catch (err) {
    console.error('Load profiles error:', err);
    showToast(`โหลดรายชื่อไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    if (!silent) hideLoading();
  }
}

function getFilteredProfiles() {
  const searchQ = state.manageFilters.search.trim().toLowerCase();
  const grade = state.manageFilters.grad;

  return state.profiles.filter((p) => {
    const haystack = [p.full_name, p.identifier, p.classroom]
      .map((v) => String(v || '').toLowerCase())
      .join(' ');
    const matchesSearch = !searchQ || haystack.includes(searchQ);

    // Grade filter (1-6) is based on the classroom column ("5/2" = ม.5)
    const matchesGrade = grade === 'all' ||
      (p.role === 'student' && gradeLevelOf(p.classroom) === grade);

    return matchesSearch && matchesGrade;
  });
}

function updateManageBulkBar() {
  if (!isStaff()) {
    el.manageBulkBar.classList.add('hidden');
    el.manageBulkBar.classList.remove('flex');
    return;
  }

  el.manageBulkBar.classList.remove('hidden');
  el.manageBulkBar.classList.add('flex');

  const visibleStudents = state.visibleStudents;
  const selectedCount = visibleStudents.filter((p) => state.selectedProfileIds.has(p.id)).length;

  el.manageDeleteSelected.textContent = `ลบที่เลือก (${selectedCount})`;
  el.manageDeleteSelected.disabled = selectedCount === 0;

  el.manageDeleteFiltered.textContent = `ลบทั้งหมดที่กรองอยู่ (${visibleStudents.length})`;
  el.manageDeleteFiltered.disabled = visibleStudents.length === 0;

  el.manageSelectAll.checked = visibleStudents.length > 0 && selectedCount === visibleStudents.length;
}

// Promote bar: staff / admin only, and only when a grade 1-6 filter is active.
function updateManagePromoteBar() {
  const grade = state.manageFilters.grad;
  const isGrade = /^[1-6]$/.test(grade);

  if (!isStaff() || !isGrade) {
    el.managePromoteBar.classList.add('hidden');
    el.managePromoteBar.classList.remove('flex');
    return;
  }

  el.managePromoteBar.classList.remove('hidden');
  el.managePromoteBar.classList.add('flex');

  if (grade === '6') {
    el.managePromoteBtn.classList.add('hidden');
    el.managePromoteBtn.disabled = true;
    el.managePromoteHint.textContent = 'ม.6 เป็นชั้นปีสุดท้าย เลื่อนชั้นไม่ได้ ให้ใช้ปุ่มลบนักเรียนที่จบการศึกษาแทน';
    return;
  }

  const nextGrade = String(Number(grade) + 1);
  const visible = state.visibleStudents;
  const selectedCount = visible.filter((p) => state.selectedProfileIds.has(p.id)).length;
  const targetCount = selectedCount > 0 ? selectedCount : visible.length;

  el.managePromoteBtn.classList.remove('hidden');
  el.managePromoteBtn.textContent = `เลื่อนชั้น ม.${grade} เป็น ม.${nextGrade}`;
  el.managePromoteBtn.disabled = targetCount === 0;
  el.managePromoteHint.textContent = selectedCount > 0
    ? `ติ๊กเลือกไว้ ${selectedCount} คน จะเลื่อนชั้นเฉพาะคนที่เลือก (ม.${grade} → ม.${nextGrade})`
    : `ไม่ได้ติ๊กเลือก จะเลื่อนชั้นนักเรียน ม.${grade} ที่แสดงอยู่ทั้งหมด ${visible.length} คน (ม.${grade} → ม.${nextGrade})`;
}

function renderProfiles() {
  const filtered = getFilteredProfiles();
  state.visibleStudents = filtered.filter((p) => p.role === 'student');

  el.manageCount.textContent = `แสดง ${filtered.length} จากทั้งหมด ${state.profiles.length} บัญชี`;
  el.manageProfilesList.innerHTML = '';

  if (filtered.length === 0) {
    el.manageEmptyState.classList.remove('hidden');
    updateManageBulkBar();
    updateManagePromoteBar();
    return;
  }

  el.manageEmptyState.classList.add('hidden');
  const fragment = document.createDocumentFragment();

  filtered.forEach((p) => {
    const role = p.role || 'student';
    const row = document.createElement('div');
    row.className = 'flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-2xl border border-brand-100 bg-brand-50/30';

    // Avatar
    const avatar = document.createElement('div');
    avatar.className = 'w-10 h-10 rounded-2xl bg-brand-100 text-brand-700 font-bold flex items-center justify-center shrink-0';
    avatar.textContent = String(p.full_name || p.identifier || '?').trim().charAt(0) || '?';

    // Info
    const info = document.createElement('div');
    info.className = 'flex-1 min-w-0';

    const nameEl = document.createElement('p');
    nameEl.className = 'text-sm font-semibold text-brand-900 truncate';
    nameEl.textContent = p.full_name || '-';

    const metaEl = document.createElement('p');
    metaEl.className = 'text-xs text-slate-500 truncate';
    metaEl.textContent = [p.identifier, p.classroom].filter(Boolean).join(' • ') || '-';

    info.appendChild(nameEl);
    info.appendChild(metaEl);

    // Controls
    const controls = document.createElement('div');
    controls.className = 'flex flex-wrap items-center gap-2 shrink-0';

    const roleBadge = document.createElement('span');
    roleBadge.className = `inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${roleBadgeClass(role)}`;
    roleBadge.textContent = roleLabel(role);
    controls.appendChild(roleBadge);

    // Admin: change role of non-admin accounts
    if (isAdmin() && role !== 'admin') {
      const select = document.createElement('select');
      select.className = 'px-2.5 py-1.5 rounded-xl border border-brand-100 bg-white focus:border-brand-400 outline-none text-xs';
      select.setAttribute('aria-label', `เปลี่ยนสิทธิ์ของ ${p.full_name || p.identifier || ''}`);
      select.dataset.id = p.id;

      const options = [
        { value: 'student', label: 'นักเรียน' },
        { value: 'teacher', label: 'คุณครู' },
        { value: 'staff', label: 'ทีมงาน FINDU' }
      ];
      options.forEach((opt) => {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (role === opt.value) o.selected = true;
        select.appendChild(o);
      });

      select.addEventListener('change', () => handleProfileRoleChange(select, role));
      controls.appendChild(select);
    }

    // Staff / admin: select + delete student accounts
    if (isStaff() && role === 'student') {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'w-4 h-4 accent-brand-600 rounded';
      checkbox.checked = state.selectedProfileIds.has(p.id);
      checkbox.setAttribute('aria-label', `เลือก ${p.full_name || p.identifier || 'นักเรียน'}`);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          state.selectedProfileIds.add(p.id);
        } else {
          state.selectedProfileIds.delete(p.id);
        }
        updateManageBulkBar();
      });
      controls.appendChild(checkbox);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors';
      delBtn.textContent = 'ลบ';
      delBtn.addEventListener('click', () => {
        confirmDeleteProfiles([p.id], `คุณต้องการลบบัญชีนักเรียน "${p.full_name || p.identifier || '-'}" ใช่หรือไม่? บัญชีเข้าสู่ระบบจะถูกลบอย่างถาวร`);
      });
      controls.appendChild(delBtn);

      // Staff / admin: edit classroom (ชั้นปี/ห้อง)
      const editClassBtn = document.createElement('button');
      editClassBtn.type = 'button';
      editClassBtn.className = 'manage-action-btn';
      editClassBtn.textContent = 'แก้ชั้นปี/ห้อง';
      editClassBtn.setAttribute('aria-label', `แก้ชั้นปี/ห้องของ ${p.full_name || p.identifier || 'นักเรียน'}`);
      editClassBtn.addEventListener('click', () => openEditClassroomModal(p));
      controls.appendChild(editClassBtn);

      // Staff / admin: reset password
      const resetPwBtn = document.createElement('button');
      resetPwBtn.type = 'button';
      resetPwBtn.className = 'manage-action-btn';
      resetPwBtn.textContent = 'เปลี่ยนรหัสผ่าน';
      resetPwBtn.setAttribute('aria-label', `เปลี่ยนรหัสผ่านของ ${p.full_name || p.identifier || 'นักเรียน'}`);
      resetPwBtn.addEventListener('click', () => openResetPasswordModal(p));
      controls.appendChild(resetPwBtn);
    }

    // Staff / admin: reset password of teacher / staff accounts (not admin)
    if (isStaff() && role !== 'student' && role !== 'admin') {
      const resetPwBtn = document.createElement('button');
      resetPwBtn.type = 'button';
      resetPwBtn.className = 'manage-action-btn';
      resetPwBtn.textContent = 'เปลี่ยนรหัสผ่าน';
      resetPwBtn.setAttribute('aria-label', `เปลี่ยนรหัสผ่านของ ${p.full_name || p.identifier || '-'}`);
      resetPwBtn.addEventListener('click', () => openResetPasswordModal(p));
      controls.appendChild(resetPwBtn);
    }

    row.appendChild(avatar);
    row.appendChild(info);
    row.appendChild(controls);
    fragment.appendChild(row);
  });

  el.manageProfilesList.appendChild(fragment);
  updateManageBulkBar();
  updateManagePromoteBar();
}

async function handleProfileRoleChange(selectEl, previousRole) {
  if (!isAdmin()) {
    selectEl.value = previousRole;
    return;
  }

  const id = selectEl.dataset.id;
  const nextRole = selectEl.value;
  if (!id || !['student', 'teacher', 'staff'].includes(nextRole)) {
    selectEl.value = previousRole;
    return;
  }

  showLoading('กำลังเปลี่ยนสิทธิ์ผู้ใช้...');

  try {
    const { error } = await supabaseClient
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', id);

    if (error) throw error;

    const target = state.profiles.find((p) => p.id === id);
    if (target) target.role = nextRole;
    if (nextRole !== 'student') state.selectedProfileIds.delete(id);

    renderProfiles();
    showToast(`เปลี่ยนสิทธิ์เป็น "${roleLabel(nextRole)}" แล้ว`, 'success');
  } catch (err) {
    console.error('Change role error:', err);
    selectEl.value = previousRole;
    showToast(`เปลี่ยนสิทธิ์ไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

function confirmDeleteProfiles(ids, desc) {
  if (!isStaff()) {
    showToast('เฉพาะทีมงาน FINDU เท่านั้นที่ลบบัญชีนักเรียนได้', 'error');
    return;
  }
  if (!ids || ids.length === 0) return;

  openConfirmModal({
    title: `ยืนยันการลบนักเรียน ${ids.length} คน`,
    desc: desc || 'บัญชีนักเรียนที่เลือกจะถูกลบออกจากระบบอย่างถาวร',
    buttonLabel: `ลบ ${ids.length} บัญชี`,
    action: () => deleteStudents(ids)
  });
}

async function deleteStudents(ids) {
  if (!isStaff()) return;
  if (!ids || ids.length === 0) return;

  showLoading('กำลังลบบัญชีนักเรียน...');

  try {
    const { data, error } = await supabaseClient.rpc('remove_students', { p_ids: ids });
    if (error) throw error;

    const deletedCount = typeof data === 'number' ? data : 0;
    ids.forEach((id) => state.selectedProfileIds.delete(id));

    await loadProfiles(true);
    await loadItems(true);

    if (deletedCount === 0) {
      showToast('ไม่พบบัญชีนักเรียนที่ลบได้ (อาจยังมีรายการของผูกอยู่)', 'info');
    } else if (deletedCount < ids.length) {
      showToast(`ลบบัญชีนักเรียนแล้ว ${deletedCount} จาก ${ids.length} คน (ที่เหลือมีข้อมูลผูกอยู่ในระบบ)`, 'info');
    } else {
      showToast(`ลบบัญชีนักเรียนแล้ว ${deletedCount} คน`, 'success');
    }
  } catch (err) {
    console.error('Delete students error:', err);
    showToast(`ลบนักเรียนไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

// ============================================================================
// Modals
// ============================================================================

// Unlock page scroll only when every modal is closed.
function updateBodyOverflowLock() {
  const modals = [
    el.detailModal, el.photoModal, el.returnModal, el.confirmModal,
    el.teacherRegisterModal, el.promoteModal, el.editClassroomModal,
    el.resetPasswordModal
  ];
  const anyOpen = modals.some((m) => m && !m.classList.contains('hidden'));
  document.body.classList.toggle('overflow-hidden', anyOpen);
}

function openPromoteModal(fromGrade, targets) {
  const nextGrade = Number(fromGrade) + 1;
  state.pendingPromote = { ids: targets.map((p) => p.id), fromGrade };

  const sample = targets.find((p) => p.classroom);
  const example = sample ? ` ตัวอย่าง: ${sample.classroom} → ${promotedClassroom(sample.classroom)}` : '';

  el.promoteModalTitle.textContent = `ยืนยันเลื่อนชั้น ม.${fromGrade} เป็น ม.${nextGrade}`;
  el.promoteModalDesc.textContent = `จะเลื่อนชั้นนักเรียน ${targets.length} คน (คงเลขห้องเดิมไว้)${example}`;
  el.promoteModalConfirmBtn.textContent = `เลื่อนชั้น ${targets.length} คน`;
  el.promoteModalConfirmBtn.disabled = targets.length === 0;
  el.promoteModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function closePromoteModal() {
  state.pendingPromote = null;
  el.promoteModal.classList.add('hidden');
  updateBodyOverflowLock();
}

async function promoteStudents() {
  const pending = state.pendingPromote;
  if (!pending || !isStaff()) {
    closePromoteModal();
    return;
  }

  const { ids, fromGrade } = pending;
  closePromoteModal();
  showLoading('กำลังเลื่อนชั้นนักเรียน...');

  try {
    const { data, error } = await supabaseClient.rpc('promote_students', {
      p_ids: ids,
      p_from_grade: Number(fromGrade)
    });
    if (error) throw error;

    const updatedCount = typeof data === 'number' ? data : 0;
    state.selectedProfileIds.clear();
    await loadProfiles(true);
    showToast(`เลื่อนชั้นนักเรียนแล้ว ${updatedCount} คน`, 'success');
  } catch (err) {
    console.error('Promote students error:', err);
    showToast(`เลื่อนชั้นนักเรียนไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

function openEditClassroomModal(profile) {
  if (!isStaff() || !profile || profile.role !== 'student') return;
  state.editingClassroomId = profile.id;
  el.editClassroomName.textContent = `${profile.full_name || profile.identifier || '-'}${profile.classroom ? ` (ปัจจุบัน ${profile.classroom})` : ' (ยังไม่มีชั้นปี/ห้อง)'}`;
  el.editClassroomInput.value = profile.classroom || '';
  el.editClassroomError.classList.add('hidden');
  el.editClassroomError.textContent = '';
  el.editClassroomModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  el.editClassroomInput.focus();
}

function closeEditClassroomModal() {
  state.editingClassroomId = null;
  el.editClassroomModal.classList.add('hidden');
  updateBodyOverflowLock();
}

async function handleEditClassroomSubmit(e) {
  e.preventDefault();
  if (!isStaff()) return;

  const id = state.editingClassroomId;
  const value = el.editClassroomInput.value.trim();
  const classroomPattern = /^(?:ม\.?|m\.?|มัธยมศึกษาปีที่)?\s*[1-6](?:\s*\/\s*\d{1,2})?$/i;

  if (!id) return;
  if (!value || !classroomPattern.test(value)) {
    el.editClassroomError.textContent = 'กรอกชั้นปี/ห้องให้ถูกต้อง เช่น 5/2 หรือ 6/2';
    el.editClassroomError.classList.remove('hidden');
    el.editClassroomInput.focus();
    return;
  }

  el.editClassroomError.classList.add('hidden');
  showLoading('กำลังบันทึกชั้นปี/ห้อง...');

  try {
    const { error } = await supabaseClient
      .from('profiles')
      .update({ classroom: value })
      .eq('id', id);
    if (error) throw error;

    const target = state.profiles.find((p) => p.id === id);
    if (target) target.classroom = value;
    closeEditClassroomModal();
    renderProfiles();
    showToast(`บันทึกชั้นปี/ห้องเป็น "${value}" แล้ว`, 'success');
  } catch (err) {
    console.error('Edit classroom error:', err);
    showToast(`บันทึกชั้นปี/ห้องไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

function openResetPasswordModal(profile) {
  if (!isStaff() || !profile) return;
  if (profile.role === 'admin' && !isAdmin()) return;
  state.resettingPasswordId = profile.id;
  el.resetPasswordName.textContent = `${profile.full_name || profile.identifier || '-'} (${profile.identifier || '-'})`;
  el.resetPasswordInput.value = '';
  el.resetPasswordError.classList.add('hidden');
  el.resetPasswordError.textContent = '';
  el.resetPasswordModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  el.resetPasswordInput.focus();
}

function closeResetPasswordModal() {
  state.resettingPasswordId = null;
  el.resetPasswordInput.value = '';
  el.resetPasswordModal.classList.add('hidden');
  updateBodyOverflowLock();
}

async function handleResetPasswordSubmit(e) {
  e.preventDefault();
  if (!isStaff()) return;

  const id = state.resettingPasswordId;
  const newPassword = el.resetPasswordInput.value;

  if (!id) return;
  if (!newPassword || newPassword.length < 6) {
    el.resetPasswordError.textContent = 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร';
    el.resetPasswordError.classList.remove('hidden');
    el.resetPasswordInput.focus();
    return;
  }

  el.resetPasswordError.classList.add('hidden');
  showLoading('กำลังเปลี่ยนรหัสผ่าน...');

  try {
    const { data, error } = await supabaseClient.rpc('admin_reset_password', {
      p_user_id: id,
      p_new_password: newPassword
    });
    if (error) throw error;
    if (data === false) throw new Error('user_not_found');

    closeResetPasswordModal();
    showToast('เปลี่ยนรหัสผ่านใหม่แล้ว', 'success');
  } catch (err) {
    console.error('Reset password error:', err);
    showToast(`เปลี่ยนรหัสผ่านไม่สำเร็จ: ${translateAuthError(err)}`, 'error');
  } finally {
    hideLoading();
  }
}

function openDetailModal(item) {
  const badge = getStatusBadgeMeta(item.status);
  const seqText = formatSeq(item.item_no);

  el.modalImage.src = item.image_url || DEFAULT_ITEM_IMAGE;
  el.modalSeqBadge.textContent = seqText ? `ลำดับ ${seqText}` : '';
  el.modalSeqBadge.classList.toggle('hidden', !seqText);
  el.modalStatusBadge.textContent = badge.label;
  el.modalStatusBadge.className = `inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${badge.className}`;
  el.modalCategoryBadge.textContent = item.category || 'อื่น ๆ';
  el.modalTitle.textContent = item.title || '-';
  el.modalFoundLocation.textContent = item.found_location || '-';
  el.modalFoundDate.textContent = formatThaiDate(item.found_date);
  el.modalPickupLocation.textContent = item.pickup_location || '-';

  el.modalReporterName.textContent = item.reporter_name || '-';
  setModalPhotoButton(el.modalReporterPhotoBtn, item.reporter_photo_url, `รูปผู้แจ้ง: ${item.reporter_name || item.title || ''}`);

  const hasReceiver = Boolean(item.receiver_name || item.receiver_photo_url);
  el.modalReceiverBlock.classList.toggle('hidden', !hasReceiver);
  el.modalReceiverName.textContent = item.receiver_name || '-';
  setModalPhotoButton(el.modalReceiverPhotoBtn, item.receiver_photo_url, `รูปผู้รับคืน: ${item.receiver_name || item.title || ''}`);

  el.detailModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function setModalPhotoButton(btn, url, caption) {
  if (url) {
    btn.classList.remove('hidden');
    btn.onclick = () => openPhotoModal(url, caption);
  } else {
    btn.classList.add('hidden');
    btn.onclick = null;
  }
}

function closeDetailModal() {
  el.detailModal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function openPhotoModal(url, caption) {
  el.photoModalImg.src = url;
  el.photoModalCaption.textContent = caption || '';
  el.photoModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function closePhotoModal() {
  el.photoModal.classList.add('hidden');
  el.photoModalImg.removeAttribute('src');
  if (el.detailModal.classList.contains('hidden') &&
      el.returnModal.classList.contains('hidden') &&
      el.confirmModal.classList.contains('hidden') &&
      el.teacherRegisterModal.classList.contains('hidden')) {
    document.body.classList.remove('overflow-hidden');
  }
}

function openConfirmModal({ title, desc, buttonLabel, action }) {
  state.pendingConfirmAction = action;
  el.confirmModalTitle.textContent = title || 'ยืนยันการลบรายการ';
  el.confirmModalDesc.textContent = desc || '';
  el.confirmDeleteBtn.textContent = buttonLabel || 'ลบรายการ';
  el.confirmModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function closeConfirmModal() {
  state.pendingConfirmAction = null;
  el.confirmModal.classList.add('hidden');
  if (el.detailModal.classList.contains('hidden') &&
      el.returnModal.classList.contains('hidden') &&
      el.teacherRegisterModal.classList.contains('hidden')) {
    document.body.classList.remove('overflow-hidden');
  }
}

async function handleConfirmDelete() {
  const action = state.pendingConfirmAction;
  closeConfirmModal();
  if (typeof action === 'function') {
    await action();
  }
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

let teacherRegisterCloseAllowed = false;

function openTeacherRegisterModal() {
  teacherRegisterCloseAllowed = false;
  state.teacherInviteCode = null;
  el.teacherRegCode.value = '';
  el.formTeacherRegister.reset();
  showTeacherRegisterStep(1);
  el.teacherRegisterModal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  el.teacherRegCode.focus();
}

// Only the X button ('x-button') and a successful sign-up ('registered') may
// close this modal. Everything else is blocked and logged.
function closeTeacherRegisterModal(reason = 'unknown') {
  console.trace('[DEBUG] closeTeacherRegisterModal called', reason);
  if (reason !== 'x-button' && reason !== 'registered') {
    console.warn('[DEBUG] blocked closeTeacherRegisterModal from:', reason);
    return;
  }
  teacherRegisterCloseAllowed = true;
  el.teacherRegisterModal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
  el.teacherRegCode.value = '';
  el.teacherRegPassword.value = '';
  showTeacherRegisterStep(1);
}

// Safety net: if anything else adds 'hidden' to the modal while it is open,
// restore it and leave a trace to find the caller.
function watchTeacherRegisterModal() {
  const modal = el.teacherRegisterModal;
  if (!modal || typeof MutationObserver === 'undefined') return;
  const observer = new MutationObserver(() => {
    if (teacherRegisterCloseAllowed) return;
    if (modal.classList.contains('hidden')) {
      console.trace('[DEBUG] unexpected hidden on #teacher-register-modal — restored');
      modal.classList.remove('hidden');
      document.body.classList.add('overflow-hidden');
    }
  });
  observer.observe(modal, { attributes: true, attributeFilter: ['class', 'style'] });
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
      closeTeacherRegisterModal('registered');
      switchRoleTab('teacher');
      el.teacherLoginId.value = identifier;
      showToast('สมัครบัญชีครูสำเร็จ กรุณายืนยันอีเมลแล้วเข้าสู่ระบบ ระบบจะให้สิทธิ์ครูโดยอัตโนมัติ', 'success');
      return;
    }

    // Let the server grant the teacher role (RLS blocks a client-side change)
    await registerTeacherProfile(state.teacherInviteCode, identifier, fullName);
    state.teacherInviteCode = null;
    closeTeacherRegisterModal('registered');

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
}

// ---------------- Install to home screen (PWA) ----------------

function isStandaloneMode() {
  return (
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

function isIosDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function hideInstallEntryPoints() {
  if (el.btnInstallApp) el.btnInstallApp.classList.add('hidden');
  if (el.pwaInstallBanner) el.pwaInstallBanner.classList.add('hidden');
}

function openInstallGuide(mode) {
  if (!el.installGuideModal) return;
  if (mode === 'ios') {
    el.installGuideTitle.textContent = 'เพิ่มไปยังหน้าจอโฮม';
    el.installGuideDesc.textContent = 'กดปุ่มแชร์ (Share) ด้านล่าง → เลือก "เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen) หากไม่เห็นเมนูนี้ ให้กดเปิดลิงก์ใน Safari ก่อน แล้วค่อยกดปุ่มแชร์ (Share) → เลือก \'เพิ่มไปยังหน้าจอโฮม\'';
  } else {
    el.installGuideTitle.textContent = 'เพิ่มไปยังหน้าจอโฮม';
    el.installGuideDesc.textContent = 'เปิดเมนูของเบราว์เซอร์ (⋮ หรือ ⋯) แล้วเลือก "ติดตั้งแอป" หรือ "เพิ่มไปยังหน้าจอโฮม"';
  }
  el.installGuideModal.classList.remove('hidden');
}

function closeInstallGuide() {
  if (el.installGuideModal) el.installGuideModal.classList.add('hidden');
}

async function handleInstallClick() {
  if (isStandaloneMode()) {
    hideInstallEntryPoints();
    return;
  }
  if (isIosDevice()) {
    openInstallGuide('ios');
    return;
  }
  const promptEvent = state.deferredInstallPrompt;
  if (!promptEvent) {
    openInstallGuide('other');
    return;
  }
  state.deferredInstallPrompt = null;
  try {
    promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice && choice.outcome === 'accepted') {
      hideInstallEntryPoints();
    }
  } catch (err) {
    console.warn('Install prompt failed:', err);
  }
}

let installControlsBound = false;

function bindInstallControls() {
  if (installControlsBound) return;
  installControlsBound = true;

  if (isStandaloneMode()) hideInstallEntryPoints();

  // Capture the deferred prompt so Chrome/Edge can open the install dialog on click.
  // preventDefault() stops the browser's default mini-infobar.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    hideInstallEntryPoints();
    closeInstallGuide();
  });

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || !target.closest) return;
    if (target.closest('#btn-install-app') || target.closest('#btn-pwa-install')) {
      handleInstallClick();
      return;
    }
    if (target.closest('[data-install-guide-close]') || target === el.installGuideModal) {
      closeInstallGuide();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeInstallGuide();
  });

  // iOS Safari shows the button always and opens the Share-sheet guide on tap.
  if (isIosDevice() && !isStandaloneMode() && el.pwaInstallBanner) {
    if (el.pwaInstallDesc) {
      el.pwaInstallDesc.textContent = 'บน iOS: แตะปุ่มแชร์ (Share) แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"';
    }
    el.pwaInstallBanner.classList.remove('hidden');
  }
}

bindInstallControls();

// ============================================================================
// Annual Report (สรุปผลรายปี) — teacher / staff / admin only
// ============================================================================

const REPORT_PAGE_SIZE = 16;
const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const REPORT_HEADERS = ['ลำดับ', 'วัน/เดือน/ปี', 'รายการนำส่ง', 'ผู้นำส่ง', 'ผู้รับคืน (ว/ด/ป)', 'ผู้บันทึก', 'หมายเหตุ'];
const REPORT_COL_WIDTHS = ['6%', '12%', '28%', '13%', '17%', '12%', '12%'];

function parseDateParts(dateStr) {
  if (!dateStr) return null;
  const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
}

function formatThaiShortDate(dateStr) {
  const p = parseDateParts(dateStr);
  if (!p) return dateStr || '';
  return `${p.d} ${THAI_MONTHS_SHORT[p.m - 1]} ${p.y + 543}`;
}

function thaiYearOf(dateStr) {
  const p = parseDateParts(dateStr);
  return p ? String(p.y + 543) : null;
}

function canViewReports() {
  return canManageItems();
}

function getReportYearOf(item) {
  return thaiYearOf(item.found_date) || thaiYearOf(item.created_at) || '';
}

function getCreatorName(createdBy) {
  if (!createdBy) return '';
  const p = state.profiles.find((x) => x.id === createdBy);
  return p ? (p.full_name || p.identifier || '') : '';
}

function getReportYearItems(year) {
  return state.items.filter((item) => getReportYearOf(item) === year);
}

function getReportFilteredItems(year, status) {
  return state.items
    .filter((item) => getReportYearOf(item) === year && (status === 'all' || item.status === status))
    .sort((a, b) => {
      const an = a.item_no === null || a.item_no === undefined ? Number.MAX_SAFE_INTEGER : Number(a.item_no);
      const bn = b.item_no === null || b.item_no === undefined ? Number.MAX_SAFE_INTEGER : Number(b.item_no);
      return an - bn;
    });
}

// Receiver cell: name on the first line, return date (ว/ด/ป) on the second line.
// When an item is returned but has no saved date yet, say so clearly.
function reportReceiverCell(item) {
  const name = item.receiver_name || '';
  const dateText = item.returned_date ? formatThaiShortDate(item.returned_date) : '';
  const lines = [];
  if (name) lines.push(name);
  if (dateText) {
    lines.push(dateText);
  } else if (name || item.status === 'claimed') {
    lines.push('ไม่ระบุวันที่');
  }
  return lines.join('\n');
}

function reportRowValues(item) {
  const titleParts = [item.title || ''];
  if (item.found_location) titleParts.push(`พบที่ ${item.found_location}`);
  return [
    item.item_no === null || item.item_no === undefined ? '' : String(item.item_no),
    formatThaiShortDate(item.found_date),
    titleParts.filter(Boolean).join('\n'),
    item.reporter_name || '',
    reportReceiverCell(item),
    getCreatorName(item.created_by),
    item.status === 'claimed' ? 'รับคืนแล้ว' : ''
  ];
}

function populateReportYearFilter() {
  const years = Array.from(new Set(state.items.map(getReportYearOf).filter(Boolean)))
    .sort((a, b) => Number(b) - Number(a));
  const current = state.reportFilters.year;
  if (!current || !years.includes(current)) {
    state.reportFilters.year = years[0] || '';
  }

  el.reportYearFilter.innerHTML = '';
  if (years.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'ยังไม่มีข้อมูล';
    el.reportYearFilter.appendChild(opt);
    return;
  }
  years.forEach((y) => {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = `พ.ศ. ${y}`;
    el.reportYearFilter.appendChild(opt);
  });
  el.reportYearFilter.value = state.reportFilters.year;
}

function renderReportPageTable(items, page) {
  el.reportTableBody.innerHTML = '';
  const fragment = document.createDocumentFragment();
  const start = (page - 1) * REPORT_PAGE_SIZE;

  for (let i = 0; i < REPORT_PAGE_SIZE; i++) {
    const item = items[start + i];
    const tr = document.createElement('tr');
    if (item) {
      tr.className = 'report-row';
      reportRowValues(item).forEach((value) => {
        const td = document.createElement('td');
        td.textContent = value;
        tr.appendChild(td);
      });
    } else {
      tr.className = 'report-row report-row-empty';
      for (let c = 0; c < REPORT_HEADERS.length; c++) {
        const td = document.createElement('td');
        td.textContent = '';
        tr.appendChild(td);
      }
    }
    fragment.appendChild(tr);
  }
  el.reportTableBody.appendChild(fragment);
}

function buildReportPrintArea(items, yearLabel) {
  el.reportPrintArea.innerHTML = '';
  const totalPages = Math.max(1, Math.ceil(items.length / REPORT_PAGE_SIZE));

  for (let p = 0; p < totalPages; p++) {
    const pageDiv = document.createElement('div');
    pageDiv.className = 'report-print-page';

    const title = document.createElement('h1');
    title.className = 'report-print-title';
    title.textContent = `กิจกรรมของหายได้คืน ประจำปี ${yearLabel}`;
    pageDiv.appendChild(title);

    const table = document.createElement('table');
    table.className = 'report-print-table';

    const colgroup = document.createElement('colgroup');
    REPORT_COL_WIDTHS.forEach((w) => {
      const col = document.createElement('col');
      col.style.width = w;
      colgroup.appendChild(col);
    });
    table.appendChild(colgroup);

    const thead = document.createElement('thead');
    const headTr = document.createElement('tr');
    REPORT_HEADERS.forEach((h) => {
      const th = document.createElement('th');
      th.textContent = h;
      headTr.appendChild(th);
    });
    thead.appendChild(headTr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    const start = p * REPORT_PAGE_SIZE;
    for (let i = 0; i < REPORT_PAGE_SIZE; i++) {
      const item = items[start + i];
      const tr = document.createElement('tr');
      if (item) {
        reportRowValues(item).forEach((value) => {
          const td = document.createElement('td');
          td.textContent = value;
          tr.appendChild(td);
        });
      } else {
        for (let c = 0; c < REPORT_HEADERS.length; c++) {
          tr.appendChild(document.createElement('td'));
        }
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    pageDiv.appendChild(table);

    const footer = document.createElement('div');
    footer.className = 'report-print-footer';
    footer.textContent = `หน้า ${p + 1} / ${totalPages}`;
    pageDiv.appendChild(footer);

    el.reportPrintArea.appendChild(pageDiv);
  }
}

function renderReport() {
  if (!canViewReports()) return;
  populateReportYearFilter();

  const year = state.reportFilters.year;
  const status = state.reportFilters.status;
  const yearItems = year ? getReportYearItems(year) : [];
  const totalCount = yearItems.length;
  const claimedCount = yearItems.filter((i) => i.status === 'claimed').length;

  el.reportStatTotal.textContent = String(totalCount);
  el.reportStatClaimed.textContent = String(claimedCount);
  el.reportStatAvailable.textContent = String(totalCount - claimedCount);

  const yearLabel = year ? `พ.ศ. ${year}` : '—';
  el.reportTableTitle.textContent = `กิจกรรมของหายได้คืน ประจำปี ${yearLabel}`;
  el.reportSubtitle.textContent = `กิจกรรมของหายได้คืน ประจำปี ${yearLabel}`;

  const filtered = year ? getReportFilteredItems(year, status) : [];
  const totalPages = Math.max(1, Math.ceil(filtered.length / REPORT_PAGE_SIZE));
  if (state.reportPage > totalPages) state.reportPage = totalPages;
  if (state.reportPage < 1) state.reportPage = 1;

  renderReportPageTable(filtered, state.reportPage);
  el.reportPageInfo.textContent = `หน้า ${state.reportPage} จาก ${totalPages}`;
  el.reportPrevBtn.disabled = state.reportPage <= 1;
  el.reportNextBtn.disabled = state.reportPage >= totalPages;

  buildReportPrintArea(filtered, yearLabel);
}

function exportReportExcel() {
  const year = state.reportFilters.year;
  if (!year) {
    showToast('ยังไม่มีข้อมูลสำหรับส่งออก', 'info');
    return;
  }
  const filtered = getReportFilteredItems(year, state.reportFilters.status);
  if (filtered.length === 0) {
    showToast('ไม่มีรายการในตัวกรองที่เลือก', 'info');
    return;
  }

  const title = `กิจกรรมของหายได้คืน ประจำปี พ.ศ. ${year}`;
  const rows = filtered.map((item) => reportRowValues(item).map((v) => v.replace(/\n/g, ' ')));
  const fileName = `FINDU_Report_${year}`;

  if (window.XLSX && window.XLSX.utils) {
    const aoa = [[title], REPORT_HEADERS, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: REPORT_HEADERS.length - 1 } }];
    ws['!cols'] = [
      { wch: 7 },
      { wch: 14 },
      { wch: 38 },
      { wch: 18 },
      { wch: 22 },
      { wch: 18 },
      { wch: 14 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `สรุปปี ${year}`);
    XLSX.writeFile(wb, `${fileName}.xlsx`);
    showToast(`ดาวน์โหลด ${fileName}.xlsx แล้ว`, 'success');
    return;
  }

  // Fallback when the SheetJS CDN is unavailable: CSV with UTF-8 BOM
  const escapeCsv = (v) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csvLines = [
    [title].map(escapeCsv).join(','),
    REPORT_HEADERS.map(escapeCsv).join(',')
  ];
  rows.forEach((r) => csvLines.push(r.map(escapeCsv).join(',')));

  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`ดาวน์โหลด ${fileName}.csv แล้ว (ไม่พบไลบรารี Excel)`, 'success');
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

  // Header actions (theme toggle is bound separately in bindThemeControls, so it
  // keeps working even if the rest of the app fails to start)
  el.btnLogout.addEventListener('click', handleLogout);
  el.btnRefresh.addEventListener('click', () => {
    if (state.currentView === 'students') {
      loadProfiles();
    } else if (state.currentView === 'report') {
      loadItems(true).then(() => {
        if (state.currentView === 'report') renderReport();
      });
    } else {
      loadItems();
    }
  });
  el.btnNavStudents.addEventListener('click', () => {
    switchMainView(state.currentView === 'students' ? 'items' : 'students');
  });
  el.btnManageBack.addEventListener('click', () => switchMainView('items'));
  el.btnNavReport.addEventListener('click', () => {
    switchMainView(state.currentView === 'report' ? 'items' : 'report');
  });
  el.btnReportBack.addEventListener('click', () => switchMainView('items'));

  // Annual report filters, pagination & export
  el.reportYearFilter.addEventListener('change', (e) => {
    state.reportFilters.year = e.target.value;
    state.reportPage = 1;
    renderReport();
  });
  el.reportStatusFilter.addEventListener('change', (e) => {
    state.reportFilters.status = e.target.value;
    state.reportPage = 1;
    renderReport();
  });
  el.reportPrevBtn.addEventListener('click', () => {
    state.reportPage = Math.max(1, state.reportPage - 1);
    renderReport();
  });
  el.reportNextBtn.addEventListener('click', () => {
    state.reportPage += 1;
    renderReport();
  });
  el.btnReportExcel.addEventListener('click', exportReportExcel);
  el.btnReportPrint.addEventListener('click', () => window.print());

  // Student filters
  el.studentSearchInput.addEventListener('input', (e) => {
    state.studentFilters.search = e.target.value;
    renderStudentItems();
  });

  el.studentStatusFilter.addEventListener('change', (e) => {
    state.studentFilters.status = e.target.value;
    renderStudentItems();
  });

  const categoryChipBase = 'category-chip shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors';
  el.studentCategoryChips.querySelectorAll('.category-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.studentFilters.category = chip.dataset.category;
      el.studentCategoryChips.querySelectorAll('.category-chip').forEach((btn) => {
        const active = btn.dataset.category === state.studentFilters.category;
        btn.className = active
          ? `${categoryChipBase} bg-brand-600 text-white`
          : `${categoryChipBase} bg-brand-50 text-brand-700 hover:bg-brand-100`;
      });
      renderStudentItems();
    });
  });

  // Image pickers
  setupImagePicker(pickers.item);
  setupImagePicker(pickers.reporter);
  setupImagePicker(pickers.receiver);

  // Manager form & filters
  el.formAddItem.addEventListener('submit', handleAddItem);

  el.teacherSearchInput.addEventListener('input', (e) => {
    state.teacherFilters.search = e.target.value;
    renderTeacherItems();
  });

  el.teacherStatusFilter.addEventListener('change', (e) => {
    state.teacherFilters.status = e.target.value;
    renderTeacherItems();
  });

  // Manage students filters & bulk actions
  el.manageSearchInput.addEventListener('input', (e) => {
    state.manageFilters.search = e.target.value;
    renderProfiles();
  });

  el.manageGradFilter.addEventListener('change', (e) => {
    state.manageFilters.grad = e.target.value;
    renderProfiles();
  });

  el.managePromoteBtn.addEventListener('click', () => {
    if (!isStaff()) return;
    const fromGrade = state.manageFilters.grad;
    if (!/^[1-5]$/.test(fromGrade)) return;

    const visible = state.visibleStudents;
    const selected = visible.filter((p) => state.selectedProfileIds.has(p.id));
    const targets = selected.length > 0 ? selected : visible;
    if (targets.length === 0) return;

    openPromoteModal(fromGrade, targets);
  });

  el.manageSelectAll.addEventListener('change', () => {
    if (!isStaff()) return;
    if (el.manageSelectAll.checked) {
      state.visibleStudents.forEach((p) => state.selectedProfileIds.add(p.id));
    } else {
      state.visibleStudents.forEach((p) => state.selectedProfileIds.delete(p.id));
    }
    renderProfiles();
  });

  el.manageDeleteSelected.addEventListener('click', () => {
    const ids = state.visibleStudents
      .filter((p) => state.selectedProfileIds.has(p.id))
      .map((p) => p.id);
    confirmDeleteProfiles(ids, `คุณต้องการลบบัญชีนักเรียนที่เลือกไว้ ${ids.length} คน ใช่หรือไม่? บัญชีเข้าสู่ระบบจะถูกลบอย่างถาวร`);
  });

  el.manageDeleteFiltered.addEventListener('click', () => {
    const ids = state.visibleStudents.map((p) => p.id);
    const desc = state.manageFilters.grad === 'all'
      ? `คุณต้องการลบนักเรียนทั้งหมดที่แสดงอยู่ ${ids.length} คน ใช่หรือไม่? บัญชีเข้าสู่ระบบจะถูกลบอย่างถาวร`
      : `คุณต้องการลบนักเรียนระดับชั้นที่กรองอยู่ทั้งหมด ${ids.length} คน ใช่หรือไม่? บัญชีเข้าสู่ระบบจะถูกลบอย่างถาวร`;
    confirmDeleteProfiles(ids, desc);
  });

  // Promote modal
  el.promoteCancelBtn.addEventListener('click', closePromoteModal);
  el.promoteModalConfirmBtn.addEventListener('click', promoteStudents);
  el.promoteModal.addEventListener('click', (e) => {
    if (e.target === el.promoteModal) closePromoteModal();
  });

  // Edit classroom modal
  el.editClassroomCancel.addEventListener('click', closeEditClassroomModal);
  el.editClassroomModal.addEventListener('click', (e) => {
    if (e.target === el.editClassroomModal) closeEditClassroomModal();
  });
  el.formEditClassroom.addEventListener('submit', handleEditClassroomSubmit);

  // Reset password modal
  el.resetPasswordCancel.addEventListener('click', closeResetPasswordModal);
  el.resetPasswordModal.addEventListener('click', (e) => {
    if (e.target === el.resetPasswordModal) closeResetPasswordModal();
  });
  el.formResetPassword.addEventListener('submit', handleResetPasswordSubmit);

  // Detail modal
  el.modalCloseBtn.addEventListener('click', closeDetailModal);
  el.detailModal.addEventListener('click', (e) => {
    if (e.target === el.detailModal) closeDetailModal();
  });

  // Photo modal
  el.photoModalClose.addEventListener('click', closePhotoModal);
  el.photoModal.addEventListener('click', (e) => {
    if (e.target === el.photoModal) closePhotoModal();
  });

  // Return modal
  el.returnCloseBtn.addEventListener('click', closeReturnModal);
  el.returnCancelBtn.addEventListener('click', closeReturnModal);
  el.returnModal.addEventListener('click', (e) => {
    if (e.target === el.returnModal) closeReturnModal();
  });
  el.formReturnItem.addEventListener('submit', handleReturnSubmit);

  // Confirm modal
  el.confirmCancelBtn.addEventListener('click', closeConfirmModal);
  el.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);
  el.confirmModal.addEventListener('click', (e) => {
    if (e.target === el.confirmModal) closeConfirmModal();
  });

  // Teacher self-registration modal
  el.btnTeacherRegister.addEventListener('click', openTeacherRegisterModal);
  // Close only with the X button: a stray backdrop click while typing must not
  // discard the step 2 form.
  el.teacherRegClose.addEventListener('click', () => closeTeacherRegisterModal('x-button'));
  el.formTeacherCode.addEventListener('submit', handleTeacherCodeSubmit);
  el.formTeacherRegister.addEventListener('submit', handleTeacherRegister);
  watchTeacherRegisterModal();

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Escape must not close the teacher registration modal while typing.
    if (!el.teacherRegisterModal.classList.contains('hidden')) return;
    closePhotoModal();
    closeDetailModal();
    closeReturnModal();
    closeConfirmModal();
    closePromoteModal();
    closeEditClassroomModal();
    closeResetPasswordModal();
  });
}

// ---------------- Theme (light / dark) ----------------

const THEME_STORAGE_KEY = 'findu_theme';

function getSystemTheme() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' || saved === 'light' ? saved : null;
  } catch (e) {
    return null;
  }
}

function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  document.querySelectorAll('[data-theme-icon]').forEach((icon) => {
    const isSun = icon.getAttribute('data-theme-icon') === 'sun';
    icon.classList.toggle('hidden', isSun ? t !== 'dark' : t === 'dark');
  });
  const label = t === 'dark' ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด';
  document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#12101c' : '#6d34c9');
}

function toggleTheme() {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch (e) {}
  applyTheme(next);
}

let themeSystemBound = false;

function initTheme() {
  applyTheme(getSavedTheme() || document.documentElement.getAttribute('data-theme') || getSystemTheme());
  if (themeSystemBound) return;
  themeSystemBound = true;
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (e) => {
      if (!getSavedTheme()) applyTheme(e.matches ? 'dark' : 'light');
    };
    if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
  }
}

// One delegated click listener handles every .theme-toggle-btn button
// (#btn-theme-toggle in the header and #btn-theme-toggle-auth on the login page).
// It runs as soon as app.js loads, without waiting for initApp.
function bindThemeControls() {
  if (document.documentElement.dataset.themeBound === '1') return;
  document.documentElement.dataset.themeBound = '1';
  document.addEventListener('click', (e) => {
    const target = e.target;
    const btn = target && target.closest ? target.closest('.theme-toggle-btn') : null;
    if (!btn) return;
    toggleTheme();
  });
  initTheme();
}

bindThemeControls();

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
      // Never switch the view while the teacher registration modal is open.
      if (!el.teacherRegisterModal.classList.contains('hidden')) return;
      state.user = null;
      state.profile = null;
      state.items = [];
      state.profiles = [];
      showAuthView();
    }
  });
}

document.addEventListener('DOMContentLoaded', initApp);
