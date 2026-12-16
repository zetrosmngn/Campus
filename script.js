/* =========================================================
   CampusTrace - versi OOP

   Peta konsep:
   - Interface      : Interface, IRenderable, IModal, IVerificationState
   - Abstract class : Report, User, VerificationState, Component, ModalComponent
   - Inheritance    : LostReport/FoundReport, GuestUser/MemberUser/AdminUser, dll.
   - Polymorphism   : method yang sama, hasil berbeda (formClass, renderItem, dll.)
   - Encapsulation  : private field (#) pada class
   - Mixin          : WithList
   - Factory        : ReportFactory, VerificationFactory
========================================================= */

/* =========================================================
   INTERFACE
   JavaScript tidak punya "interface" bawaan, jadi kontraknya
   diperiksa sendiri saat objek dibuat.
========================================================= */
class Interface {
  #name;
  #methods;

  constructor(name, methods) {
    this.#name = name;
    this.#methods = methods;
  }

  ensureImplementedBy(object) {
    this.#methods.forEach(method => {
      if (typeof object[method] !== 'function') {
        throw new Error(`${object.constructor.name} belum mengimplementasikan ${this.#name}.${method}()`);
      }
    });
  }
}

const IRenderable = new Interface('IRenderable', ['render']);
const IModal = new Interface('IModal', ['open', 'close', 'isOpen']);
const IVerificationState = new Interface('IVerificationState', ['canApprove', 'canReject', 'rejectNote']);

/* =========================================================
   UTILITAS
========================================================= */
class Html {
  static escape(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  static byId(id) {
    return document.getElementById(id);
  }
}

class Toast {
  static show(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    Html.byId('toastContainer').appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }
}

class ImageCompressor {
  #maxSize;
  #maxLength;

  constructor(maxSize = 1200, maxLength = 550000) {
    this.#maxSize = maxSize;
    this.#maxLength = maxLength;
  }

  compress(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Foto gagal dibaca.'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('Foto tidak valid.'));
        image.onload = () => this.#draw(image, resolve, reject);
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  #draw(image, resolve, reject) {
    const scale = Math.min(1, this.#maxSize / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

    let compressed = '';
    for (const quality of [0.75, 0.6, 0.45, 0.3]) {
      compressed = canvas.toDataURL('image/jpeg', quality);
      if (compressed.length <= this.#maxLength) break;
    }
    if (compressed.length > this.#maxLength) {
      reject(new Error('Ukuran foto terlalu besar setelah dikompres. Pilih foto yang lebih kecil.'));
      return;
    }
    resolve(compressed);
  }
}

/* =========================================================
   STATUS VERIFIKASI (abstract + polymorphism)
========================================================= */
class VerificationState {
  constructor() {
    if (new.target === VerificationState) {
      throw new Error('VerificationState adalah abstract class.');
    }
    IVerificationState.ensureImplementedBy(this);
  }

  get key() { throw new Error('Getter key wajib dioverride.'); }
  get label() { throw new Error('Getter label wajib dioverride.'); }
  get tabLabel() { return this.label; }
  get decisionMessage() { return ''; }

  canApprove() { return true; }
  canReject() { return true; }
  rejectNote() { return ''; }

  badge() {
    return `<span class="verif-badge ${this.key}">${this.label}</span>`;
  }
}

class PendingState extends VerificationState {
  get key() { return 'pending'; }
  get label() { return 'Menunggu verifikasi'; }
  get tabLabel() { return 'Menunggu'; }
}

class ApprovedState extends VerificationState {
  get key() { return 'approved'; }
  get label() { return 'Terverifikasi'; }
  get tabLabel() { return 'Disetujui'; }
  get decisionMessage() { return 'Laporan disetujui dan tampil di board.'; }
  canApprove() { return false; }
}

class RejectedState extends VerificationState {
  get key() { return 'rejected'; }
  get label() { return 'Ditolak'; }
  get decisionMessage() { return 'Laporan ditolak.'; }
  canReject() { return false; }

  rejectNote(reason) {
    return reason ? `<p class="reject-note">Alasan penolakan: ${Html.escape(reason)}</p>` : '';
  }
}

class VerificationFactory {
  static #states = [new PendingState(), new ApprovedState(), new RejectedState()];

  static all() {
    return this.#states;
  }

  static from(key) {
    return this.#states.find(state => state.key === key) || this.#states[0];
  }
}

/* =========================================================
   MODEL LAPORAN (abstract + inheritance + polymorphism)
========================================================= */
class Report {
  #data;

  constructor(data) {
    if (new.target === Report) {
      throw new Error('Report adalah abstract class.');
    }
    this.#data = data;
  }

  get id() { return this.#data.id; }
  get type() { return this.#data.type; }
  get title() { return this.#data.title; }
  get category() { return this.#data.category; }
  get location() { return this.#data.location; }
  get date() { return this.#data.date; }
  get description() { return this.#data.description; }
  get image() { return this.#data.image; }
  get status() { return this.#data.status; }
  get authorUid() { return this.#data.authorUid; }
  get authorName() { return this.#data.authorName; }
  get authorEmail() { return this.#data.authorEmail; }
  get createdAt() { return this.#data.createdAt || 0; }
  get verification() { return this.#data.verification || 'pending'; }
  get state() { return VerificationFactory.from(this.verification); }

  /** Class CSS tombol tipe di form. Wajib dioverride. */
  static get formClass() { throw new Error('formClass wajib dioverride.'); }

  verificationBadge() {
    return this.state.badge();
  }

  rejectNote() {
    return this.state.rejectNote(this.#data.rejectReason);
  }

  matches({ keyword, status, category }) {
    const matchKeyword =
      this.title.toLowerCase().includes(keyword) ||
      this.description.toLowerCase().includes(keyword) ||
      this.location.toLowerCase().includes(keyword);
    const matchStatus = status === 'all' || this.type === status;
    const matchCategory = category === 'All' || this.category === category;
    return matchKeyword && matchStatus && matchCategory;
  }

  nextStatus() {
    return this.status === 'Active' ? 'Returned' : 'Active';
  }

  toObject() {
    return { ...this.#data };
  }
}

class LostReport extends Report {
  static get formClass() { return 'active-lost'; }
}

class FoundReport extends Report {
  static get formClass() { return 'active-found'; }
}

class ReportFactory {
  static classFor(type) {
    return type === 'LOST' ? LostReport : FoundReport;
  }

  static create(data) {
    const ReportClass = this.classFor(data.type);
    return new ReportClass(data);
  }
}

/* =========================================================
   MODEL PENGGUNA (abstract + inheritance + polymorphism)
========================================================= */
class User {
  constructor() {
    if (new.target === User) {
      throw new Error('User adalah abstract class.');
    }
  }

  get isLoggedIn() { throw new Error('Getter isLoggedIn wajib dioverride.'); }
  get isAdmin() { return false; }
  owns() { return false; }
  subscribeReports() {}
}

class GuestUser extends User {
  get isLoggedIn() { return false; }
}

class MemberUser extends User {
  constructor(account) {
    super();
    this.uid = account.uid;
    this.name = account.displayName || account.email;
    this.email = account.email;
    this.picture = account.photoURL || '';
    this.color = '#0B6E69';
  }

  get isLoggedIn() { return true; }
  get newVerification() { return 'pending'; }

  owns(report) {
    return report.authorUid === this.uid;
  }

  savedMessage() {
    return 'Laporan terkirim dan menunggu verifikasi admin sebelum tampil di board.';
  }

  subscribeReports(repository, store) {
    store.watch('own', repository.byAuthor(this.uid));
  }

  avatarHtml() {
    return this.picture
      ? `<img src="${this.picture}" alt="${Html.escape(this.name)}" referrerpolicy="no-referrer" />`
      : this.name.charAt(0).toUpperCase();
  }
}

class AdminUser extends MemberUser {
  get isAdmin() { return true; }
  get newVerification() { return 'approved'; }

  savedMessage(isEdit) {
    return isEdit ? 'Laporan berhasil diperbarui!' : 'Laporan berhasil dipublikasikan!';
  }

  subscribeReports(repository, store) {
    store.watch('admin', repository.all());
  }
}

/* =========================================================
   DATA: REPOSITORY & STORE
========================================================= */
class ReportRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  get #collection() { return this.#db.collection('reports'); }

  approved() { return this.#collection.where('verification', '==', 'approved'); }
  byAuthor(uid) { return this.#collection.where('authorUid', '==', uid); }
  all() { return this.#collection; }
  newId() { return this.#collection.doc().id; }
  save(report) { return this.#collection.doc(report.id).set(report.toObject()); }
  update(id, changes) { return this.#collection.doc(id).update(changes); }
  delete(id) { return this.#collection.doc(id).delete(); }

  async isAdmin(uid) {
    const doc = await this.#db.collection('admins').doc(uid).get();
    return doc.exists;
  }
}

class ReportStore {
  #sources = { public: [], own: [], admin: [] };
  #unsubscribers = {};
  #reports = [];
  #onChange;

  constructor(onChange) {
    this.#onChange = onChange;
  }

  watch(source, query) {
    this.#unsubscribers[source] = query.onSnapshot(snapshot => {
      this.#sources[source] = snapshot.docs.map(doc => ReportFactory.create({ ...doc.data(), id: doc.id }));
      this.merge();
    }, error => {
      console.error('Gagal memuat laporan dari Firestore:', error);
      Toast.show('Laporan gagal dimuat. Periksa konfigurasi dan Firestore Rules.');
    });
  }

  detachPrivate() {
    ['own', 'admin'].forEach(source => {
      if (this.#unsubscribers[source]) this.#unsubscribers[source]();
      delete this.#unsubscribers[source];
      this.#sources[source] = [];
    });
  }

  merge() {
    const map = new Map();
    Object.values(this.#sources).flat().forEach(report => map.set(report.id, report));
    this.#reports = [...map.values()].sort((a, b) => b.createdAt - a.createdAt);
    this.#onChange();
  }

  find(id) { return this.#reports.find(report => report.id === id); }
  approved() { return this.byVerification('approved'); }
  byVerification(key) { return this.#reports.filter(report => report.verification === key); }
  ownedBy(user) { return this.#reports.filter(report => user.owns(report)); }
}

/* =========================================================
   KOMPONEN DASAR (abstract)
========================================================= */
class Component {
  constructor(app) {
    if (new.target === Component) {
      throw new Error('Component adalah abstract class.');
    }
    this.app = app;
    IRenderable.ensureImplementedBy(this);
  }

  refreshIcons() {
    lucide.createIcons();
  }
}

class ModalComponent extends Component {
  constructor(app, elementId) {
    super(app);
    if (new.target === ModalComponent) {
      throw new Error('ModalComponent adalah abstract class.');
    }
    this.element = Html.byId(elementId);
    IModal.ensureImplementedBy(this);
  }

  open() {
    this.element.classList.add('open');
    this.refreshIcons();
  }

  close() {
    this.element.classList.remove('open');
  }

  isOpen() {
    return this.element.classList.contains('open');
  }

  closeOnBackdrop() {
    this.element.addEventListener('click', event => {
      if (event.target === this.element) this.close();
    });
  }
}

/* Mixin: kemampuan menampilkan daftar laporan */
const WithList = Base => class extends Base {
  renderItem() {
    throw new Error(`${this.constructor.name} wajib mengoverride renderItem().`);
  }

  renderList(container, items, emptyHtml) {
    if (items.length === 0) {
      container.innerHTML = emptyHtml;
    } else {
      container.innerHTML = items.map(item => this.renderItem(item)).join('');
    }
    this.refreshIcons();
  }

  thumbnail(item) {
    return item.image
      ? `<img src="${item.image}" class="my-report-thumb" alt="${Html.escape(item.title)}" />`
      : `<div class="my-report-thumb"><i data-lucide="package"></i></div>`;
  }
};

/* =========================================================
   STATISTIK & BOARD
========================================================= */
class StatsView extends Component {
  render() {
    const approved = this.app.store.approved();
    Html.byId('statTotal').textContent = approved.length;
    Html.byId('statActive').textContent = approved.filter(r => r.status === 'Active').length;
    Html.byId('statReturned').textContent = approved.filter(r => r.status === 'Returned').length;
  }
}

class BoardView extends WithList(Component) {
  get filters() {
    return {
      keyword: Html.byId('searchInput').value.toLowerCase().trim(),
      status: Html.byId('statusFilter').value,
      category: Html.byId('categoryFilter').value
    };
  }

  render() {
    const grid = Html.byId('reportsGrid');
    const approved = this.app.store.approved();
    const filters = this.filters;

    if (approved.length === 0) {
      this.renderList(grid, [], `
        <div class="empty-state">
          <div class="empty-state-icon">
            <i data-lucide="inbox"></i>
          </div>
          <h3>Belum ada laporan di board</h3>
          <p>Jadilah yang pertama melaporkan barang hilang atau temuan di kampus.</p>
          <button class="btn btn-primary btn-sm" onclick="openReportModal()">
            <i data-lucide="plus"></i> Buat laporan pertama
          </button>
        </div>
      `);
      return;
    }

    this.renderList(grid, approved.filter(report => report.matches(filters)), `
      <div class="empty-state">
        <h3>Tidak ada laporan yang cocok</h3>
        <p>Coba ubah kata kunci pencarian atau filter kategori di atas.</p>
      </div>
    `);
  }

  renderItem(item) {
    return `
      <article class="report-card" onclick="openDetailModal('${item.id}')">
        <div class="card-image-wrap">
          <span class="type-badge ${item.type}">${item.type}</span>
          ${item.image
            ? `<img src="${item.image}" alt="${Html.escape(item.title)}" />`
            : `<div class="card-placeholder-img">
                 <i data-lucide="package" style="width:32px;height:32px;"></i>
                 <span style="font-size:0.78rem;">Tanpa foto</span>
               </div>`}
        </div>

        <div class="card-body">
          <div class="card-meta-top">
            <span class="card-category">${Html.escape(item.category)}</span>
            <span class="card-status ${item.status}">
              <span class="status-dot"></span> ${item.status}
            </span>
          </div>

          <h3 class="card-title">${Html.escape(item.title)}</h3>
          <p class="card-desc">${Html.escape(item.description)}</p>

          <div class="card-footer">
            <div class="card-info-group">
              <span class="card-info-item">
                <i data-lucide="map-pin"></i> ${Html.escape(item.location)}
              </span>
              <span class="card-info-item">
                <i data-lucide="calendar"></i> ${Html.escape(item.date)}
              </span>
            </div>
            <span class="card-arrow">
              <i data-lucide="arrow-up-right"></i>
            </span>
          </div>
        </div>
      </article>
    `;
  }

  reset() {
    Html.byId('searchInput').value = '';
    Html.byId('statusFilter').value = 'all';
    Html.byId('categoryFilter').value = 'All';
    this.render();
  }
}

/* =========================================================
   NAVBAR
========================================================= */
class NavbarView extends Component {
  render() {
    const area = Html.byId('navAuthArea');
    const banner = Html.byId('modalAuthBanner');
    const user = this.app.user;

    area.innerHTML = user.isLoggedIn ? this.#memberHtml(user) : this.#guestHtml();
    if (banner) banner.classList.toggle('hidden', user.isLoggedIn);
    this.refreshIcons();
  }

  #guestHtml() {
    return `
      <button class="nav-signin-btn" onclick="openAuthModal('user')">Login pengguna</button>
      <button class="nav-admin-btn" onclick="openAuthModal('admin')">Login admin</button>
      <button class="btn btn-primary btn-sm" onclick="openReportModal()">
        <i data-lucide="plus"></i> Report item
      </button>
    `;
  }

  #memberHtml(user) {
    const { store } = this.app;
    const adminItem = user.isAdmin ? `
      <button class="dropdown-item" onclick="openAdminModal()">
        <span class="dropdown-item-left">
          <i data-lucide="shield-check"></i> Panel Admin
        </span>
        <span class="badge-count">${store.byVerification('pending').length}</span>
      </button>` : '';

    return `
      <button class="btn btn-primary btn-sm" onclick="openReportModal()">
        <i data-lucide="plus"></i> Report item
      </button>

      <div class="profile-menu-wrapper">
        <button class="profile-trigger" onclick="toggleProfileDropdown(event)">
          <div class="user-avatar" style="background:${user.color}">${user.avatarHtml()}</div>
          <span class="user-name-short">${Html.escape(user.name)}</span>
          <i data-lucide="chevron-down" style="width:15px;height:15px;color:#5C6B6A;"></i>
        </button>

        <div class="profile-dropdown hidden" id="profileDropdown">
          <div class="dropdown-user-info">
            <strong>${Html.escape(user.name)} ${user.isAdmin ? '<span class="admin-chip">ADMIN</span>' : ''}</strong>
            <span>${Html.escape(user.email)}</span>
          </div>

          <button class="dropdown-item" onclick="openMyReportsModal()">
            <span class="dropdown-item-left">
              <i data-lucide="folder-kanban"></i> Manage Laporan Saya
            </span>
            <span class="badge-count">${store.ownedBy(user).length}</span>
          </button>

          <button class="dropdown-item" onclick="closeDropdown(); openReportModal();">
            <span class="dropdown-item-left">
              <i data-lucide="plus-circle"></i> Buat Laporan Baru
            </span>
          </button>

          ${adminItem}

          <button class="dropdown-item logout" onclick="logoutUser()">
            <span class="dropdown-item-left">
              <i data-lucide="log-out"></i> Sign out
            </span>
          </button>
        </div>
      </div>
    `;
  }

  toggleDropdown() {
    const dropdown = Html.byId('profileDropdown');
    if (dropdown) dropdown.classList.toggle('hidden');
  }

  closeDropdown() {
    const dropdown = Html.byId('profileDropdown');
    if (dropdown) dropdown.classList.add('hidden');
  }
}

/* =========================================================
   MODAL LOGIN / DAFTAR
========================================================= */
class AuthModal extends ModalComponent {
  requestedMode = 'user';

  constructor(app) {
    super(app, 'authModal');
  }

  render(mode = 'user-chooser') {
    const box = Html.byId('authBox');
    const isAdminLogin = mode === 'admin-signin';
    const signingUp = mode === 'user-signup';
    const ready = this.app.auth.ready;
    const setupNotice = ready ? '' : `
      <div class="auth-notice">
        Login belum aktif. Isi konfigurasi Firebase di <strong>firebase-config.js</strong>,
        aktifkan Authentication (Google dan Email/Password), lalu siapkan Firestore.
      </div>`;
    const googleButton = `
      <button type="button" class="google-btn" onclick="loginWithGoogle()" ${ready ? '' : 'disabled'}>
        <svg width="18" height="18" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
          <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
        </svg>
        <span>Lanjutkan dengan Google</span>
      </button>
    `;

    if (mode === 'user-chooser') {
      box.innerHTML = `
        <h3 class="auth-box-title">Login pengguna</h3>
        <p class="auth-box-sub">Masuk atau buat akun untuk mengelola laporanmu.</p>
        ${setupNotice}
        <div class="auth-choice-group">
          <button type="button" class="btn btn-primary btn-block" onclick="renderMainAuthForm('user-signin')">Login pengguna</button>
          <button type="button" class="btn btn-outline btn-block" onclick="renderMainAuthForm('user-signup')">Buat akun pengguna</button>
        </div>
        <div class="auth-divider"><span>atau</span></div>
        ${googleButton}
      `;
    } else {
      const backAction = isAdminLogin ? 'closeAuthModal()' : "renderMainAuthForm('user-chooser')";
      box.innerHTML = `
        <button type="button" class="text-link-btn auth-back-link" onclick="${backAction}">&larr; ${isAdminLogin ? 'Kembali ke beranda' : 'Kembali'}</button>
        <h3 class="auth-box-title">${isAdminLogin ? 'Login Admin' : signingUp ? 'Buat akun pengguna' : 'Login pengguna'}</h3>
        <p class="auth-box-sub">${isAdminLogin ? 'Masuk menggunakan akun yang telah terdaftar sebagai admin.' : signingUp ? 'Daftar untuk berbagi laporan dengan komunitas.' : 'Masuk untuk mengelola laporanmu di CampusTrace.'}</p>
        ${setupNotice}
        ${isAdminLogin ? '<div class="auth-notice">Halaman ini khusus admin. Akun akan diperiksa sebelum akses diberikan.</div>' : ''}
        <form id="emailAuthForm">
          ${signingUp ? `<div class="form-group"><label for="authName">Nama lengkap</label><input id="authName" type="text" autocomplete="name" required /></div>` : ''}
          <div class="form-group"><label for="authEmail">Email</label><input id="authEmail" type="email" autocomplete="email" required /></div>
          <div class="form-group"><label for="authPassword">Password</label><input id="authPassword" type="password" minlength="6" autocomplete="${signingUp ? 'new-password' : 'current-password'}" required /></div>
          <button type="submit" class="btn btn-primary btn-block" ${ready ? '' : 'disabled'}>${isAdminLogin ? 'Login Admin' : signingUp ? 'Buat akun' : 'Login pengguna'}</button>
        </form>
        <div class="auth-divider"><span>atau</span></div>
        ${googleButton}
        ${isAdminLogin ? '' : `<p class="auth-switch">${signingUp ? 'Sudah punya akun?' : 'Belum punya akun?'}
          <button type="button" class="auth-inline-link" onclick="renderMainAuthForm('${signingUp ? 'user-signin' : 'user-signup'}')">${signingUp ? 'Login' : 'Buat akun'}</button>
        </p>`}
      `;
      Html.byId('emailAuthForm').addEventListener('submit', event => this.#submit(event, signingUp));
    }
    this.refreshIcons();
  }

  async #submit(event, signingUp) {
    event.preventDefault();
    const { auth } = this.app;
    if (!auth.ready) return;

    const email = Html.byId('authEmail').value.trim();
    const password = Html.byId('authPassword').value;
    try {
      if (signingUp) {
        await auth.signUp(Html.byId('authName').value.trim(), email, password);
      } else {
        await auth.signIn(email, password);
      }
    } catch (error) {
      Toast.show(auth.errorMessage(error));
    }
  }

  open(mode = 'user') {
    this.requestedMode = mode;
    this.render(mode === 'admin' ? 'admin-signin' : 'user-chooser');
    super.open();
  }
}

/* =========================================================
   MODAL BUAT / EDIT LAPORAN
========================================================= */
class ReportFormModal extends ModalComponent {
  #type = 'LOST';
  #image = '';
  #compressor = new ImageCompressor();

  constructor(app) {
    super(app, 'reportModal');
    Html.byId('itemImage').addEventListener('change', event => this.#pickImage(event));
    Html.byId('reportForm').addEventListener('submit', event => this.#submit(event));
  }

  render(report) {
    Html.byId('editReportId').value = report ? report.id : '';
    Html.byId('reportModalTitle').textContent = report ? 'Perbarui laporan' : 'Buat laporan baru';
    document.querySelector('#submitReportBtn span').textContent = report ? 'Simpan perubahan' : 'Publikasikan laporan';

    if (!report) {
      this.setType('LOST');
      Html.byId('itemDate').valueAsDate = new Date();
      return;
    }

    this.setType(report.type);
    Html.byId('itemName').value = report.title;
    Html.byId('itemCategory').value = report.category;
    Html.byId('itemLocation').value = report.location;
    Html.byId('itemDate').value = report.date;
    Html.byId('itemDesc').value = report.description;
    if (report.image) this.#showImage(report.image, 'Ganti foto barang');
  }

  open(editId = null) {
    Html.byId('reportForm').reset();
    this.clearImage();

    const report = editId ? this.app.store.find(editId) : null;
    if (editId && !report) return;

    this.render(report);
    this.app.navbar.render();
    super.open();
  }

  setType(type) {
    this.#type = type;
    const lost = Html.byId('btnTypeLost');
    const found = Html.byId('btnTypeFound');
    lost.className = 'type-btn';
    found.className = 'type-btn';

    const button = type === 'LOST' ? lost : found;
    button.classList.add(ReportFactory.classFor(type).formClass);
  }

  clearImage() {
    this.#image = '';
    Html.byId('itemImage').value = '';
    Html.byId('imagePreview').src = '';
    Html.byId('imagePreviewContainer').classList.add('hidden');
    Html.byId('fileNameLabel').textContent = 'Tambah foto barang (opsional)';
  }

  #showImage(source, label) {
    this.#image = source;
    Html.byId('imagePreview').src = source;
    Html.byId('imagePreviewContainer').classList.remove('hidden');
    Html.byId('fileNameLabel').textContent = label;
  }

  async #pickImage(event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      this.#showImage(await this.#compressor.compress(file), file.name);
    } catch (error) {
      Html.byId('itemImage').value = '';
      Toast.show(error.message);
    }
  }

  async #submit(event) {
    event.preventDefault();
    const { app } = this;
    const user = app.user;

    if (!user.isLoggedIn || !app.auth.ready) {
      this.close();
      app.openAuth();
      Toast.show('Login dulu untuk memublikasikan laporan.');
      return;
    }

    const editId = Html.byId('editReportId').value;
    const fields = {
      type: this.#type,
      title: Html.byId('itemName').value.trim(),
      category: Html.byId('itemCategory').value,
      location: Html.byId('itemLocation').value.trim(),
      date: Html.byId('itemDate').value,
      description: Html.byId('itemDesc').value.trim(),
      image: this.#image,
      verification: user.newVerification,
      rejectReason: ''
    };

    try {
      let data;
      if (editId) {
        const existing = app.store.find(editId);
        if (!existing || !user.owns(existing)) {
          Toast.show('Kamu tidak punya izin untuk mengubah laporan ini.');
          return;
        }
        data = { ...existing.toObject(), ...fields };
      } else {
        data = {
          ...fields,
          id: app.repository.newId(),
          status: 'Active',
          authorUid: user.uid,
          authorEmail: user.email,
          authorName: user.name,
          createdAt: Date.now()
        };
      }

      await app.repository.save(ReportFactory.create(data));
      this.close();
      Toast.show(user.savedMessage(Boolean(editId)));
    } catch (error) {
      console.error('Gagal menyimpan laporan:', error);
      Toast.show('Laporan gagal disimpan. Periksa koneksi dan Firestore Rules.');
    }
  }
}

/* =========================================================
   MODAL DETAIL
========================================================= */
class DetailModal extends ModalComponent {
  constructor(app) {
    super(app, 'detailModal');
  }

  render(item) {
    const user = this.app.user;

    Html.byId('detailModalBody').innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
        <span class="type-badge ${item.type}" style="position:static;">${item.type}</span>
        <span class="card-category">${Html.escape(item.category)}</span>
        <span class="card-status ${item.status}"><span class="status-dot"></span> ${item.status}</span>
        ${item.verificationBadge()}
      </div>

      <h2 class="modal-title">${Html.escape(item.title)}</h2>

      ${item.image ? `<img src="${item.image}" class="detail-img" alt="${Html.escape(item.title)}" />` : ''}

      <p style="color:#142221;font-size:0.96rem;line-height:1.65;">${Html.escape(item.description)}</p>

      <div class="detail-meta-list">
        <div>
          <span>Lokasi terakhir / ditemukan</span>
          <strong>${Html.escape(item.location)}</strong>
        </div>
        <div>
          <span>Tanggal kejadian</span>
          <strong>${Html.escape(item.date)}</strong>
        </div>
        <div>
          <span>Dilaporkan oleh</span>
          <strong>${Html.escape(item.authorName)}</strong>
        </div>
        <div>
          <span>Kontak pelapor</span>
          <strong>${Html.escape(item.authorEmail)}</strong>
        </div>
      </div>

      ${user.owns(item)
        ? `<div style="margin-top:20px;display:flex;gap:10px;justify-content:flex-end;">
             <button class="btn btn-outline btn-sm" onclick="closeDetailModal(); openReportModal('${item.id}');">
               <i data-lucide="pencil"></i> Edit Laporan Ini
             </button>
             <button class="btn btn-danger-outline btn-sm" onclick="closeDetailModal(); deleteMyReport('${item.id}');">
               <i data-lucide="trash-2"></i> Hapus
             </button>
           </div>`
        : ''}

      ${user.isAdmin ? `<div style="margin-top:20px;">${item.rejectNote()}${this.app.adminModal.actionsHtml(item, true)}</div>` : ''}
    `;
  }

  open(id) {
    const item = this.app.store.find(id);
    if (!item) return;
    this.render(item);
    super.open();
  }
}

/* =========================================================
   MODAL LAPORAN SAYA
========================================================= */
class MyReportsModal extends WithList(ModalComponent) {
  constructor(app) {
    super(app, 'myReportsModal');
  }

  render() {
    this.renderList(Html.byId('myReportsList'), this.app.store.ownedBy(this.app.user), `
      <div class="empty-state">
        <p style="margin-bottom:12px;">Kamu belum memiliki laporan yang dibuat dengan akun ini.</p>
        <button class="btn btn-primary btn-sm" onclick="closeMyReportsModal(); openReportModal();">
          <i data-lucide="plus"></i> Buat laporan pertamamu
        </button>
      </div>
    `);
  }

  renderItem(item) {
    return `
      <div class="my-report-item">
        <div class="my-report-left">
          ${this.thumbnail(item)}
          <div class="my-report-info">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="type-badge ${item.type}" style="position:static;padding:2px 8px;">${item.type}</span>
              <span class="card-status ${item.status}"><span class="status-dot"></span> ${item.status}</span>
            </div>
            <h4>${Html.escape(item.title)}</h4>
            ${item.verificationBadge()}
            ${item.rejectNote()}
            <div class="my-report-meta">
              ${Html.escape(item.location)} &bull; ${Html.escape(item.date)} &bull; ${Html.escape(item.category)}
            </div>
          </div>
        </div>

        <div class="my-report-actions">
          <button class="btn btn-outline btn-sm" onclick="toggleReportStatus('${item.id}')" title="Ubah status aktif/selesai">
            <i data-lucide="check-circle-2"></i>
            ${item.status === 'Active' ? 'Tandai Selesai' : 'Aktifkan Lagi'}
          </button>
          <button class="btn btn-outline btn-sm" onclick="openReportModal('${item.id}')" title="Perbarui laporan">
            <i data-lucide="pencil"></i> Edit
          </button>
          <button class="btn btn-danger-outline btn-sm" onclick="deleteMyReport('${item.id}')" title="Hapus laporan">
            <i data-lucide="trash-2"></i> Hapus
          </button>
        </div>
      </div>
    `;
  }

  open() {
    const user = this.app.user;
    this.app.navbar.closeDropdown();
    if (!user.isLoggedIn) {
      this.app.openAuth();
      return;
    }

    Html.byId('profileHeaderBox').innerHTML = `
      <div class="profile-avatar-lg" style="background:${user.color}">${user.avatarHtml()}</div>
      <div>
        <strong style="font-size:1.08rem;display:block;">${Html.escape(user.name)}</strong>
        <span style="font-size:0.86rem;color:#5C6B6A;">${Html.escape(user.email)}</span>
      </div>
    `;
    this.render();
    super.open();
  }
}

/* =========================================================
   PANEL ADMIN
========================================================= */
class AdminModal extends WithList(ModalComponent) {
  #filter = 'pending';

  constructor(app) {
    super(app, 'adminModal');
  }

  render() {
    const { store } = this.app;
    Html.byId('adminTabs').innerHTML = VerificationFactory.all().map(state => `
      <button type="button" class="admin-tab ${this.#filter === state.key ? 'active' : ''}" onclick="setAdminFilter('${state.key}')">${state.tabLabel} (${store.byVerification(state.key).length})</button>
    `).join('');

    this.renderList(
      Html.byId('adminList'),
      store.byVerification(this.#filter),
      `<div class="empty-state"><p>Tidak ada laporan di kategori ini.</p></div>`
    );
  }

  renderItem(item) {
    return `
      <div class="my-report-item admin-report-item">
        <div class="my-report-left" style="cursor:pointer;" onclick="openDetailModal('${item.id}')" title="Lihat detail">
          ${this.thumbnail(item)}
          <div class="my-report-info">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="type-badge ${item.type}" style="position:static;padding:2px 8px;">${item.type}</span>
              ${item.verificationBadge()}
            </div>
            <h4>${Html.escape(item.title)}</h4>
            <div class="my-report-meta">
              ${Html.escape(item.location)} &bull; ${Html.escape(item.date)} &bull; ${Html.escape(item.category)}
            </div>
            <div class="my-report-meta">Pelapor: ${Html.escape(item.authorName)} (${Html.escape(item.authorEmail)})</div>
            ${item.rejectNote()}
          </div>
        </div>
        ${this.actionsHtml(item)}
      </div>
    `;
  }

  actionsHtml(item, inDetail = false) {
    const approve = item.state.canApprove()
      ? `<button class="btn btn-outline btn-sm btn-approve" onclick="verifyReport('${item.id}', 'approved')"><i data-lucide="check"></i> Setujui</button>`
      : '';
    const reject = item.state.canReject()
      ? `<button class="btn btn-outline btn-sm" onclick="rejectReport('${item.id}')"><i data-lucide="x-circle"></i> Tolak</button>`
      : '';
    const closeFirst = inDetail ? 'closeDetailModal(); ' : '';
    return `
      <div class="my-report-actions admin-actions">
        ${approve}${reject}
        <button class="btn btn-danger-outline btn-sm" onclick="${closeFirst}deleteMyReport('${item.id}')"><i data-lucide="trash-2"></i> Hapus</button>
      </div>`;
  }

  setFilter(filter) {
    this.#filter = filter;
    this.render();
  }

  open() {
    this.app.navbar.closeDropdown();
    if (!this.app.user.isAdmin) return;
    this.render();
    super.open();
  }
}

/* =========================================================
   AUTENTIKASI
========================================================= */
class AuthService {
  #auth = null;

  get ready() { return this.#auth !== null; }

  connect() {
    this.#auth = firebase.auth();
  }

  onChange(callback) { this.#auth.onAuthStateChanged(callback); }
  signIn(email, password) { return this.#auth.signInWithEmailAndPassword(email, password); }
  signInWithGoogle() { return this.#auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
  signOut() { return this.#auth.signOut(); }

  async signUp(name, email, password) {
    const credential = await this.#auth.createUserWithEmailAndPassword(email, password);
    await credential.user.updateProfile({ displayName: name });
  }

  errorMessage(error) {
    const messages = {
      'auth/email-already-in-use': 'Email ini sudah terdaftar. Silakan sign in.',
      'auth/invalid-email': 'Format email tidak valid.',
      'auth/weak-password': 'Password minimal 6 karakter.',
      'auth/user-not-found': 'Akun tidak ditemukan. Silakan sign up.',
      'auth/wrong-password': 'Password tidak sesuai.',
      'auth/invalid-credential': 'Email atau password tidak sesuai.',
      'auth/popup-closed-by-user': 'Login Google dibatalkan.',
      'auth/unauthorized-domain': 'Domain situs belum diizinkan di Firebase Authentication.'
    };
    return messages[error.code] || `Login gagal: ${error.message}`;
  }
}

/* =========================================================
   APLIKASI UTAMA (menghubungkan semua objek)
========================================================= */
class CampusTraceApp {
  user = new GuestUser();
  auth = new AuthService();
  repository = null;

  constructor() {
    this.store = new ReportStore(() => this.refresh());
    this.navbar = new NavbarView(this);
    this.board = new BoardView(this);
    this.stats = new StatsView(this);
    this.authModal = new AuthModal(this);
    this.reportModal = new ReportFormModal(this);
    this.detailModal = new DetailModal(this);
    this.myReportsModal = new MyReportsModal(this);
    this.adminModal = new AdminModal(this);
  }

  start() {
    Html.byId('itemDate').valueAsDate = new Date();
    [this.navbar, this.board, this.stats].forEach(view => view.render());
    this.#setupEvents();
    lucide.createIcons();
    this.#initFirebase();
  }

  #setupEvents() {
    Html.byId('searchInput').addEventListener('input', () => this.board.render());
    Html.byId('statusFilter').addEventListener('change', () => this.board.render());
    Html.byId('categoryFilter').addEventListener('change', () => this.board.render());
    [this.reportModal, this.detailModal, this.myReportsModal, this.adminModal]
      .forEach(modal => modal.closeOnBackdrop());
    document.addEventListener('click', () => this.navbar.closeDropdown());
  }

  #initFirebase() {
    const config = window.FIREBASE_CONFIG;
    const configIsReady = config &&
      config.apiKey && config.authDomain && config.projectId && config.appId &&
      !Object.values(config).some(value => String(value).startsWith('ISI_'));

    if (!configIsReady) {
      this.authModal.render();
      return;
    }

    try {
      if (!firebase.apps.length) firebase.initializeApp(config);
      this.auth.connect();
      this.repository = new ReportRepository(firebase.firestore());
      this.store.watch('public', this.repository.approved());
      this.auth.onChange(account => this.#handleAuthChange(account));
    } catch (error) {
      console.error('Firebase gagal diinisialisasi:', error);
      Toast.show('Firebase gagal diinisialisasi. Periksa firebase-config.js.');
    }
  }

  async #handleAuthChange(account) {
    this.user = account ? new MemberUser(account) : new GuestUser();
    this.store.detachPrivate();

    if (account) {
      try {
        if (await this.repository.isAdmin(account.uid)) this.user = new AdminUser(account);
      } catch (error) {
        console.error('Gagal memeriksa status admin:', error);
      }
      if (this.authModal.requestedMode === 'admin' && !this.user.isAdmin) {
        await this.auth.signOut();
        Toast.show('Akun ini tidak memiliki akses admin. Gunakan akun admin yang terdaftar.');
        return;
      }
      this.user.subscribeReports(this.repository, this.store);
    } else {
      this.myReportsModal.close();
      this.adminModal.close();
    }

    this.store.merge();
    if (this.authModal.isOpen()) {
      if (account) this.authModal.close();
      else this.authModal.render(this.authModal.requestedMode === 'admin' ? 'admin-signin' : 'user-chooser');
    }
  }

  refresh() {
    [this.board, this.stats, this.navbar].forEach(view => view.render());
    if (this.user.isLoggedIn && this.myReportsModal.isOpen()) this.myReportsModal.render();
    if (this.user.isAdmin && this.adminModal.isOpen()) this.adminModal.render();
  }

  openAuth(mode = 'user') {
    if (mode === 'admin' && this.user.isAdmin) {
      this.adminModal.open();
      return;
    }
    this.authModal.open(mode);
  }

  async loginWithGoogle() {
    if (!this.auth.ready) return;
    try {
      await this.auth.signInWithGoogle();
    } catch (error) {
      Toast.show(this.auth.errorMessage(error));
    }
  }

  async logout() {
    try {
      await this.auth.signOut();
      this.myReportsModal.close();
      Toast.show('Anda telah keluar dari akun.');
    } catch (error) {
      Toast.show(this.auth.errorMessage(error));
    }
  }

  async toggleStatus(id) {
    const report = this.store.find(id);
    if (!report) return;
    const status = report.nextStatus();
    try {
      await this.repository.update(id, { status });
      Toast.show(`Status diubah menjadi ${status}`);
    } catch (error) {
      console.error('Gagal mengubah status laporan:', error);
      Toast.show('Status gagal diubah. Periksa koneksi dan Firestore Rules.');
    }
  }

  async deleteReport(id) {
    if (!confirm('Yakin ingin menghapus laporan ini secara permanen?')) return;
    try {
      await this.repository.delete(id);
      Toast.show('Laporan berhasil dihapus.');
    } catch (error) {
      console.error('Gagal menghapus laporan:', error);
      Toast.show('Laporan gagal dihapus. Periksa koneksi dan Firestore Rules.');
    }
  }

  async verifyReport(id, decision, reason = '') {
    if (!this.user.isAdmin) return;
    try {
      await this.repository.update(id, {
        verification: decision,
        rejectReason: reason,
        verifiedBy: this.user.email,
        verifiedAt: Date.now()
      });
      this.detailModal.close();
      Toast.show(VerificationFactory.from(decision).decisionMessage);
    } catch (error) {
      console.error('Gagal memverifikasi laporan:', error);
      Toast.show('Verifikasi gagal. Periksa koneksi dan Firestore Rules.');
    }
  }

  rejectReport(id) {
    const reason = prompt('Alasan penolakan (opsional, akan terlihat oleh pelapor):');
    if (reason === null) return;
    this.verifyReport(id, 'rejected', reason.trim());
  }

  closeAllViews() {
    [this.reportModal, this.detailModal, this.myReportsModal, this.authModal, this.adminModal]
      .forEach(modal => modal.close());
  }
}

/* =========================================================
   JEMBATAN KE HTML
   index.html memakai onclick="namaFungsi()", jadi nama fungsi
   lama dipertahankan agar HTML tidak perlu diubah.
========================================================= */
const app = new CampusTraceApp();
document.addEventListener('DOMContentLoaded', () => app.start());

function openAuthModal(mode) { app.openAuth(mode); }
function closeAuthModal() { app.authModal.close(); }
function renderMainAuthForm(mode) { app.authModal.render(mode); }
function loginWithGoogle() { app.loginWithGoogle(); }
function logoutUser() { app.logout(); }
function toggleProfileDropdown(event) { event.stopPropagation(); app.navbar.toggleDropdown(); }
function closeDropdown() { app.navbar.closeDropdown(); }
function resetFilters() { app.board.reset(); }
function openReportModal(editId) { app.reportModal.open(editId); }
function closeReportModal() { app.reportModal.close(); }
function setReportType(type) { app.reportModal.setType(type); }
function clearImageUpload() { app.reportModal.clearImage(); }
function openMyReportsModal() { app.myReportsModal.open(); }
function closeMyReportsModal() { app.myReportsModal.close(); }
function toggleReportStatus(id) { app.toggleStatus(id); }
function deleteMyReport(id) { app.deleteReport(id); }
function openDetailModal(id) { app.detailModal.open(id); }
function closeDetailModal() { app.detailModal.close(); }
function closeAllViews() { app.closeAllViews(); }
function openAdminModal() { app.adminModal.open(); }
function closeAdminModal() { app.adminModal.close(); }
function setAdminFilter(filter) { app.adminModal.setFilter(filter); }
function verifyReport(id, decision, reason) { app.verifyReport(id, decision, reason); }
function rejectReport(id) { app.rejectReport(id); }
