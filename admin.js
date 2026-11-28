import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const FIREBASE_CONFIG = {
  projectId: 'flash-heading-7k58t',
  appId: '1:398286607157:web:27980bbf065599bf38b27c',
  apiKey: 'AIzaSyCkNojbrSEhj-GmrO9YDZ2CjVkAWecY8bk',
  authDomain: 'flash-heading-7k58t.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-globalbusinessfo-d3f08d8a-dc38-430b-912d-adb57721f83e',
  storageBucket: 'flash-heading-7k58t.firebasestorage.app',
  messagingSenderId: '398286607157',
};

const ALLOWED_ADMIN_EMAIL = 'info@admin.apsana.com.np';

const firebaseApp = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp, FIREBASE_CONFIG.firestoreDatabaseId);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function handleFirestoreError(error, operationType, path) {
  const user = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user ? user.uid : null,
      email: user ? user.email : null,
      emailVerified: user ? user.emailVerified : null,
      isAnonymous: user ? user.isAnonymous : null,
      tenantId: user ? user.tenantId : null,
      providerInfo: user
        ? user.providerData.map((provider) => ({
            providerId: provider.providerId,
            displayName: provider.displayName,
            email: provider.email,
            photoUrl: provider.photoURL,
          }))
        : [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

const DOCUMENT_TEMPLATES = {
  US: [
    { name: 'Articles of Organization', category: 'Company Document' },
    { name: 'Certificate of Formation', category: 'Company Document' },
    { name: 'EIN Confirmation Letter (CP-575)', category: 'Company Document' },
    { name: 'EIN Verification Letter (147C)', category: 'Company Document' },
    { name: 'Operating Agreement', category: 'Company Document' },
    { name: 'Certificate of Good Standing', category: 'Company Document' },
    { name: 'State Business License', category: 'Company Document' },
    { name: 'Annual Report', category: 'Company Document' },
    { name: 'Registered Agent Confirmation', category: 'Company Document' },
    { name: 'Certificate of Existence', category: 'Company Document' },
    { name: 'Commercial Office Lease Agreement', category: 'Address Proof' },
    { name: 'Signed Coworking Space Agreement', category: 'Address Proof' },
    { name: 'Utility Bill', category: 'Address Proof' },
    { name: 'Business Bank Statement', category: 'Address Proof' },
    { name: 'Business Insurance Policy', category: 'Address Proof' },
    { name: 'Business Tax Return', category: 'Address Proof' },
    { name: 'Government Business License', category: 'Address Proof' },
    { name: 'Office Rent Invoice', category: 'Address Proof' },
    { name: 'Property Ownership Document', category: 'Address Proof' },
    { name: 'Internet Service Invoice', category: 'Address Proof' },
  ],
  UK: [
    { name: 'Certificate of Incorporation', category: 'Company Document' },
    { name: 'Memorandum of Association', category: 'Company Document' },
    { name: 'Articles of Association', category: 'Company Document' },
    { name: 'IN01 Registration Form Copy', category: 'Company Document' },
    { name: 'Share Certificate(s)', category: 'Company Document' },
    { name: 'PSC Register', category: 'Company Document' },
    { name: 'UTR Number Letter (HMRC)', category: 'Company Document' },
    { name: 'VAT Registration Certificate', category: 'Company Document' },
    { name: 'Confirmation Statement (CS01)', category: 'Company Document' },
    { name: 'Certificate of Good Standing (UK)', category: 'Company Document' },
    { name: 'UK Commercial Office Lease Agreement', category: 'Address Proof' },
    { name: 'UK Coworking Space Agreement', category: 'Address Proof' },
    { name: 'UK Utility Bill', category: 'Address Proof' },
    { name: 'UK Business Bank Statement', category: 'Address Proof' },
    { name: 'UK Business Insurance Certificate', category: 'Address Proof' },
    { name: 'HMRC Corporation Tax Letter', category: 'Address Proof' },
    { name: 'Local Council Business Rates Bill', category: 'Address Proof' },
    { name: 'Office Rent Invoice (UK)', category: 'Address Proof' },
    { name: 'Property Landlord Authorization', category: 'Address Proof' },
    { name: 'UK Business Broadband Invoice', category: 'Address Proof' },
  ],
};

const STATUS_LABELS = {
  pending: 'Pending',
  new: 'Pending',
  processing: 'Processing',
  in_progress: 'Processing',
  documents_sent: 'Documents Sent',
  completed: 'Completed',
};

const state = {
  orders: [],
  communications: [],
  selectedOrderId: null,
  filterKey: 'all',
  searchQuery: '',
  activeTab: 'overview',
  selectedDocs: new Set(),
  ordersUnsub: null,
  commsUnsub: null,
};

function normalizeStatus(status) {
  if (status === 'new' || status === 'pending') return 'pending';
  if (status === 'in_progress' || status === 'processing') return 'processing';
  if (status === 'documents_sent') return 'documents_sent';
  if (status === 'completed') return 'completed';
  return 'pending';
}

function createEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function clearEl(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function showView(viewId) {
  [
    'auth-loading-view',
    'auth-signin-view',
    'auth-verify-view',
    'auth-denied-view',
    'dashboard-view',
  ].forEach((id) => {
    document.getElementById(id).classList.toggle('hidden', id !== viewId);
  });
}

function showBanner(msg, type = 'info') {
  const banner = document.getElementById('dashboard-banner');
  if (!msg) {
    banner.classList.add('hidden');
    banner.textContent = '';
    return;
  }
  banner.className = `alert-box alert-${type}`;
  banner.textContent = msg;
  banner.classList.remove('hidden');
}

function showInlineFeedback(elId, msg, type = 'success') {
  const el = document.getElementById(elId);
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.className = `alert-box alert-${type}`;
  el.textContent = msg;
  el.classList.remove('hidden');
}

function cleanupListeners() {
  if (state.ordersUnsub) {
    state.ordersUnsub();
    state.ordersUnsub = null;
  }
  if (state.commsUnsub) {
    state.commsUnsub();
    state.commsUnsub = null;
  }
  state.orders = [];
  state.communications = [];
  state.selectedOrderId = null;
}

function getSelectedOrder() {
  return state.orders.find((o) => o.id === state.selectedOrderId) || null;
}

function getFilteredOrders() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.orders.filter((order) => {
    const norm = normalizeStatus(order.status);
    if (state.filterKey === 'pending' && norm !== 'pending') return false;
    if (state.filterKey === 'processing' && norm !== 'processing') return false;
    if (state.filterKey === 'documents_sent' && norm !== 'documents_sent') return false;
    if (state.filterKey === 'completed' && norm !== 'completed') return false;
    if (state.filterKey === 'US' && order.jurisdiction !== 'US') return false;
    if (state.filterKey === 'UK' && order.jurisdiction !== 'UK') return false;

    if (!q) return true;
    const haystack = [
      order.referenceId,
      order.companyName,
      order.founderName,
      order.email,
      order.phone,
      order.clientCountry,
      order.city,
      order.stateOrRegionName,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function renderKpis() {
  let pending = 0;
  let processing = 0;
  let completedOrDocs = 0;

  state.orders.forEach((order) => {
    const norm = normalizeStatus(order.status);
    if (norm === 'pending') pending += 1;
    else if (norm === 'processing') processing += 1;
    else if (norm === 'documents_sent' || norm === 'completed') completedOrDocs += 1;
  });

  document.getElementById('kpi-total').textContent = String(state.orders.length);
  document.getElementById('kpi-pending').textContent = String(pending);
  document.getElementById('kpi-processing').textContent = String(processing);
  document.getElementById('kpi-completed').textContent = String(completedOrDocs);
}

function renderOrdersList() {
  const listEl = document.getElementById('orders-list');
  const filtered = getFilteredOrders();
  document.getElementById('orders-count-label').textContent =
    `${filtered.length} ${filtered.length === 1 ? 'order' : 'orders'}`;

  clearEl(listEl);

  if (filtered.length === 0) {
    const empty = createEl(
      'div',
      'inspector-empty',
      state.orders.length === 0
        ? 'No formation orders submitted yet.'
        : 'No orders match the current filter or search.'
    );
    listEl.appendChild(empty);
    return;
  }

  filtered.forEach((order) => {
    const norm = normalizeStatus(order.status);
    const btn = createEl(
      'button',
      `order-row-btn${order.id === state.selectedOrderId ? ' active' : ''}`
    );
    btn.type = 'button';

    const top = createEl('div', 'order-row-top');
    top.appendChild(createEl('span', 'order-ref', order.referenceId || order.id));
    top.appendChild(
      createEl('span', `badge badge-${norm}`, STATUS_LABELS[norm] || 'Pending')
    );

    const company = createEl('p', 'order-company', order.companyName || 'Untitled Company');
    const meta = createEl(
      'p',
      'order-meta',
      `${order.founderName || 'Founder'} · ${order.clientCountry || 'International'}`
    );

    const foot = createEl('div', 'order-row-foot');
    foot.appendChild(
      createEl(
        'span',
        '',
        `${order.jurisdiction === 'UK' ? 'UK LTD' : 'US LLC'} · ${order.priceDisplay || ''}`
      )
    );
    foot.appendChild(createEl('span', 'font-mono', order.submittedDate || ''));

    btn.appendChild(top);
    btn.appendChild(company);
    btn.appendChild(meta);
    btn.appendChild(foot);

    btn.addEventListener('click', () => {
      selectOrder(order.id);
    });

    listEl.appendChild(btn);
  });
}

function subscribeCommunications(orderId) {
  if (state.commsUnsub) {
    state.commsUnsub();
    state.commsUnsub = null;
  }
  state.communications = [];
  renderHistory();

  if (!orderId) return;

  const commPath = `orders/${orderId}/communications`;
  const q = query(collection(db, 'orders', orderId, 'communications'), orderBy('createdAt', 'desc'));
  state.commsUnsub = onSnapshot(
    q,
    (snap) => {
      state.communications = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderHistory();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, commPath);
      } catch {
        showBanner('Could not load communication logs for this order.', 'danger');
      }
    }
  );
}

function applyContactTemplate(order, templateKey) {
  if (!order) return;
  const jurLabel = order.jurisdiction === 'UK' ? 'UK Private Limited Company (UK LTD)' : 'US LLC';

  if (templateKey === 'payment') {
    document.getElementById('contact-subject').value =
      `Invoice & Onboarding Fee (${order.priceDisplay}) — ${order.companyName} (${order.referenceId})`;
    document.getElementById('contact-message').value =
      `Hello ${order.founderName},\n\nThank you for choosing LLCLTD APSANA for your ${jurLabel} formation (${order.companyName}, Reference: ${order.referenceId}).\n\nPlease reply to confirm your preferred payment method for the all-inclusive ${order.priceDisplay} package so our incorporation desk can proceed with registration in ${order.city}, ${order.stateOrRegionName}.\n\nBest regards,\nLLCLTD APSANA Desk`;
  } else if (templateKey === 'kyc') {
    document.getElementById('contact-subject').value =
      `KYC & Passport Verification Needed — ${order.companyName} (${order.referenceId})`;
    document.getElementById('contact-message').value =
      `Hello ${order.founderName},\n\nTo complete the statutory filing and banking preparation (${(order.selectedBanks || []).join(', ')}) for ${order.companyName}, please share:\n1. Clear copy of Founder Passport\n2. Residential address proof\n3. Confirmation of company spelling\n\nBest regards,\nLLCLTD APSANA Desk`;
  } else {
    document.getElementById('contact-subject').value =
      `Order Received: ${order.companyName} (${order.referenceId})`;
    document.getElementById('contact-message').value =
      `Hello ${order.founderName},\n\nWe have received your ${jurLabel} formation order (${order.referenceId}) for ${order.companyName} in ${order.city}, ${order.stateOrRegionName}.\n\nSelected banking partners: ${(order.selectedBanks || []).join(', ')}.\n\nOur incorporation team has started reviewing your details and will guide you step-by-step.\n\nBest regards,\nLLCLTD APSANA Desk`;
  }

  updateContactActionLinks();
}

function updateContactActionLinks() {
  const order = getSelectedOrder();
  if (!order) return;

  const subject = document.getElementById('contact-subject').value.trim();
  const message = document.getElementById('contact-message').value.trim();
  const phoneDigits = String(order.phone || '').replace(/\D/g, '');
  const waText = encodeURIComponent(`${subject ? subject + '\n\n' : ''}${message}`);

  const waHref = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${waText}`
    : `https://wa.me/?text=${waText}`;
  const gmailHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    order.email || ''
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  const mailtoHref = `mailto:${encodeURIComponent(order.email || '')}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(message)}`;

  document.getElementById('contact-whatsapp-link').href = waHref;
  document.getElementById('contact-gmail-link').href = gmailHref;
  document.getElementById('contact-mailto-link').href = mailtoHref;
}

function getSelectedDocumentNames() {
  return Array.from(state.selectedDocs);
}

function updateDocActionLinks() {
  const order = getSelectedOrder();
  if (!order) return;

  const selected = getSelectedDocumentNames();
  const subject = document.getElementById('docs-subject').value.trim();
  const note = document.getElementById('docs-note').value.trim();
  const docListText =
    selected.length > 0
      ? `\n\nIncluded Formation & Compliance Documents (${selected.length}):\n${selected
          .map((d, i) => `${i + 1}. ${d}`)
          .join('\n')}`
      : '';
  const fullBody = `${note}${docListText}\n\nReference: ${order.referenceId}\nLLCLTD APSANA`;
  const phoneDigits = String(order.phone || '').replace(/\D/g, '');

  document.getElementById('docs-gmail-link').href =
    `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      order.email || ''
    )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(fullBody)}`;
  document.getElementById('docs-mailto-link').href = `mailto:${encodeURIComponent(
    order.email || ''
  )}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(fullBody)}`;
  document.getElementById('docs-whatsapp-link').href = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(`${subject}\n\n${fullBody}`)}`
    : `https://wa.me/?text=${encodeURIComponent(`${subject}\n\n${fullBody}`)}`;
}

function renderDocChecklist(order) {
  const container = document.getElementById('doc-checklist-container');
  clearEl(container);

  const docs = DOCUMENT_TEMPLATES[order.jurisdiction === 'UK' ? 'UK' : 'US'];
  docs.forEach((item) => {
    const label = createEl('label', 'doc-check-item');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = state.selectedDocs.has(item.name);
    cb.addEventListener('change', () => {
      if (cb.checked) state.selectedDocs.add(item.name);
      else state.selectedDocs.delete(item.name);
      updateDocActionLinks();
    });

    const textWrap = document.createElement('div');
    textWrap.appendChild(createEl('span', 'doc-check-name', item.name));
    textWrap.appendChild(createEl('span', 'doc-check-cat', item.category));

    label.appendChild(cb);
    label.appendChild(textWrap);
    container.appendChild(label);
  });

  document.getElementById('docs-subject').value =
    `Formation & Compliance Package — ${order.companyName} (${order.referenceId})`;
  document.getElementById('docs-note').value =
    `Hello ${order.founderName},\n\nAttached/listed below are the prepared documents for ${order.companyName} (${order.city}, ${order.stateOrRegionName}). Please review and reply if any update is needed for banking onboarding.`;

  updateDocActionLinks();
}

function renderHistory() {
  const container = document.getElementById('history-list');
  clearEl(container);

  if (state.communications.length === 0) {
    container.appendChild(
      createEl('div', 'inspector-empty', 'No customer contact or document dispatches logged yet.')
    );
    return;
  }

  state.communications.forEach((entry) => {
    const card = createEl('div', 'history-item');
    const head = createEl('div', 'history-head');
    head.appendChild(createEl('p', 'history-subject', entry.subject || 'Outreach'));

    const ts =
      entry.createdAt && typeof entry.createdAt.toDate === 'function'
        ? entry.createdAt.toDate().toISOString().replace('T', ' ').slice(0, 16)
        : '';
    head.appendChild(
      createEl(
        'span',
        'history-meta',
        `${entry.deliveryMethod || 'log'} · ${entry.recipient || ''} ${ts ? '· ' + ts : ''}`
      )
    );

    const msg = createEl('p', 'history-msg', entry.message || '');
    card.appendChild(head);
    card.appendChild(msg);

    if (Array.isArray(entry.documentsIncluded) && entry.documentsIncluded.length > 0) {
      card.appendChild(
        createEl(
          'p',
          'history-docs',
          `Documents (${entry.documentsIncluded.length}): ${entry.documentsIncluded.join(', ')}`
        )
      );
    }

    container.appendChild(card);
  });
}

function renderInspector() {
  const order = getSelectedOrder();
  const emptyEl = document.getElementById('inspector-empty');
  const contentEl = document.getElementById('inspector-content');

  if (!order) {
    emptyEl.classList.remove('hidden');
    contentEl.classList.add('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  contentEl.classList.remove('hidden');

  const norm = normalizeStatus(order.status);
  document.getElementById('insp-ref').textContent = order.referenceId || order.id;
  const badge = document.getElementById('insp-status-badge');
  badge.className = `badge badge-${norm}`;
  badge.textContent = STATUS_LABELS[norm] || 'Pending';

  document.getElementById('insp-jur-badge').textContent =
    order.jurisdiction === 'UK' ? 'UK LTD' : 'US LLC';
  document.getElementById('insp-company').textContent = order.companyName || '';
  document.getElementById('insp-subtitle').textContent = `${order.founderName || ''} · ${
    order.clientCountry || ''
  }`;
  document.getElementById('insp-submitted-date').textContent = order.submittedDate || '';

  document.getElementById('ov-founder').textContent = order.founderName || '—';
  document.getElementById('ov-country').textContent = order.clientCountry || '—';
  document.getElementById('ov-email').textContent = order.email || '—';
  document.getElementById('ov-phone').textContent = order.phone || '—';
  document.getElementById('ov-package').textContent = `${order.packageTitle || ''} (${
    order.priceDisplay || ''
  })`;
  document.getElementById('ov-location').textContent = `${order.city || ''}, ${
    order.stateOrRegionName || ''
  }`;
  document.getElementById('ov-banks').textContent = Array.isArray(order.selectedBanks)
    ? order.selectedBanks.join(', ')
    : '—';
  document.getElementById('ov-notes').textContent = order.notes || 'None provided';
  document.getElementById('ov-sent-docs-count').textContent = String(order.sentDocumentsCount || 0);

  document.getElementById('status-select').value = norm;
  document.getElementById('admin-notes-input').value = order.adminNotes || '';
  document.getElementById('status-save-feedback').textContent = '';

  document.getElementById('delete-confirm-group').classList.add('hidden');
  document.getElementById('delete-order-init-btn').classList.remove('hidden');
  showInlineFeedback('contact-feedback', '');
  showInlineFeedback('docs-feedback', '');

  applyContactTemplate(order, 'welcome');
  renderDocChecklist(order);
}

function selectOrder(orderId) {
  state.selectedOrderId = orderId;
  const order = getSelectedOrder();
  state.selectedDocs.clear();
  if (order) {
    const defaultDocs = DOCUMENT_TEMPLATES[order.jurisdiction === 'UK' ? 'UK' : 'US'].slice(0, 5);
    defaultDocs.forEach((d) => state.selectedDocs.add(d.name));
  }
  renderOrdersList();
  renderInspector();
  subscribeCommunications(orderId);
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('[data-insp-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-insp-tab') === tabName);
  });
  ['overview', 'contact', 'documents', 'history'].forEach((t) => {
    document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== tabName);
  });
}

function attachOrdersListener() {
  cleanupListeners();
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
  state.ordersUnsub = onSnapshot(
    q,
    (snap) => {
      state.orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderKpis();

      if (state.selectedOrderId && !state.orders.some((o) => o.id === state.selectedOrderId)) {
        state.selectedOrderId = null;
      }
      if (!state.selectedOrderId && state.orders.length > 0) {
        selectOrder(state.orders[0].id);
      } else {
        renderOrdersList();
        renderInspector();
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch {
        showBanner(
          'Firestore denied access to orders. Verify info@admin.apsana.com.np has a verified email and matching rules.',
          'danger'
        );
      }
    }
  );
}

async function logCommunication({ type, subject, message, recipient, documentsIncluded, deliveryMethod }) {
  const order = getSelectedOrder();
  const user = auth.currentUser;
  if (!order || !user || !user.email) return;

  const commPath = `orders/${order.id}/communications`;
  try {
    await addDoc(collection(db, 'orders', order.id, 'communications'), {
      type,
      subject: String(subject || 'Order Update').slice(0, 200),
      message: String(message || 'Logged outreach').slice(0, 4000),
      recipient: String(recipient || order.email || order.phone || 'customer').slice(0, 160),
      documentsIncluded: Array.isArray(documentsIncluded)
        ? documentsIncluded.map((d) => String(d).slice(0, 120)).slice(0, 40)
        : [],
      attachmentNames: [],
      deliveryMethod,
      sentByEmail: user.email,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, commPath);
  }
}

function formatAuthError(error) {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is disabled in Firebase Console. Enable it under Authentication -> Sign-in method -> Email/Password, or use Sign in with Google.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Incorrect password or account not set up yet. If this is your first login, click "First-time setup: Register admin account" below or use "Forgot password?".';
    case 'auth/user-not-found':
      return 'No Firebase user found for info@admin.apsana.com.np. Enter your chosen password and click "First-time setup: Register admin account" below.';
    case 'auth/email-already-in-use':
      return 'info@admin.apsana.com.np is already registered. Use "Sign in with Email & Password" or click "Forgot password?".';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized yet. Add this hostname under Firebase Console -> Authentication -> Settings -> Authorized domains.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Allow popups or sign in with Email & Password.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing login.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your connection and try again.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}

function setAuthMessages({ error = '', status = '' }) {
  const errBox = document.getElementById('auth-error-box');
  const statusBox = document.getElementById('auth-status-box');
  if (error) {
    errBox.textContent = error;
    errBox.classList.remove('hidden');
  } else {
    errBox.textContent = '';
    errBox.classList.add('hidden');
  }

  if (status) {
    statusBox.textContent = status;
    statusBox.classList.remove('hidden');
  } else {
    statusBox.textContent = '';
    statusBox.classList.add('hidden');
  }
}

async function evaluateAdminUser(user) {
  const headerControls = document.getElementById('header-user-controls');
  const signedInEmail = document.getElementById('signed-in-email');

  if (!user) {
    cleanupListeners();
    headerControls.classList.add('hidden');
    signedInEmail.textContent = '';
    showView('auth-signin-view');
    return;
  }

  const email = (user.email || '').toLowerCase();
  headerControls.classList.remove('hidden');
  signedInEmail.textContent = user.email || 'Signed-in user';

  if (email !== ALLOWED_ADMIN_EMAIL) {
    cleanupListeners();
    document.getElementById('denied-email-label').textContent = user.email || 'Unknown user';
    document.getElementById('denied-error-box').classList.add('hidden');
    showView('auth-denied-view');
    return;
  }

  if (user.emailVerified !== true) {
    cleanupListeners();
    showInlineFeedback('verify-feedback-box', '');
    showView('auth-verify-view');
    return;
  }

  showView('dashboard-view');
  attachOrdersListener();
}

function bindEvents() {
  document.getElementById('toggle-password-btn').addEventListener('click', () => {
    const pwInput = document.getElementById('login-password');
    const toggleBtn = document.getElementById('toggle-password-btn');
    const showing = pwInput.type === 'text';
    pwInput.type = showing ? 'password' : 'text';
    toggleBtn.textContent = showing ? 'Show' : 'Hide';
    toggleBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
  });

  document.getElementById('google-signin-btn').addEventListener('click', async () => {
    setAuthMessages({});
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthMessages({ error: formatAuthError(error) });
    }
  });

  document.getElementById('email-signin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setAuthMessages({});
    const email = document.getElementById('login-email').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;

    if (email !== ALLOWED_ADMIN_EMAIL) {
      setAuthMessages({
        error: `Only ${ALLOWED_ADMIN_EMAIL} is authorized to access this admin panel.`,
      });
      return;
    }
    if (!password) {
      setAuthMessages({ error: 'Enter your Firebase admin password.' });
      return;
    }

    const submitBtn = document.getElementById('email-signin-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      setAuthMessages({ error: formatAuthError(error) });
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign in with Email & Password';
    }
  });

  document.getElementById('register-admin-btn').addEventListener('click', async () => {
    setAuthMessages({});
    const email = document.getElementById('login-email').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;

    if (email !== ALLOWED_ADMIN_EMAIL) {
      setAuthMessages({
        error: `Registration is restricted exclusively to ${ALLOWED_ADMIN_EMAIL}.`,
      });
      return;
    }
    if (password.length < 6) {
      setAuthMessages({
        error: 'Enter your desired admin password (at least 6 characters) above, then click Register.',
      });
      return;
    }

    const regBtn = document.getElementById('register-admin-btn');
    regBtn.disabled = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(cred.user);
      showInlineFeedback(
        'verify-feedback-box',
        `Account created and verification email sent to ${ALLOWED_ADMIN_EMAIL}. Open the link in Zoho Mail, then click "I Verified — Enter Dashboard".`,
        'success'
      );
    } catch (error) {
      setAuthMessages({ error: formatAuthError(error) });
    } finally {
      regBtn.disabled = false;
    }
  });

  document.getElementById('reset-password-btn').addEventListener('click', async () => {
    setAuthMessages({});
    const email = document.getElementById('login-email').value.trim().toLowerCase();
    if (email !== ALLOWED_ADMIN_EMAIL) {
      setAuthMessages({
        error: `Password reset is only available for ${ALLOWED_ADMIN_EMAIL}.`,
      });
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthMessages({
        status: `Password reset link sent to ${email}. Check your Zoho Mail inbox or spam folder.`,
      });
    } catch (error) {
      setAuthMessages({ error: formatAuthError(error) });
    }
  });

  document.getElementById('send-verify-btn').addEventListener('click', async () => {
    const user = auth.currentUser;
    if (!user) return;
    const btn = document.getElementById('send-verify-btn');
    btn.disabled = true;
    try {
      await sendEmailVerification(user);
      showInlineFeedback(
        'verify-feedback-box',
        `Verification email sent to ${user.email}. Click the link in your inbox, then click "I Verified — Enter Dashboard".`,
        'success'
      );
    } catch (error) {
      showInlineFeedback('verify-feedback-box', formatAuthError(error), 'danger');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('refresh-verify-btn').addEventListener('click', async () => {
    const user = auth.currentUser;
    if (!user) return;
    const btn = document.getElementById('refresh-verify-btn');
    btn.disabled = true;
    try {
      await user.reload();
      await user.getIdToken(true);
      if (auth.currentUser && auth.currentUser.emailVerified) {
        await evaluateAdminUser(auth.currentUser);
      } else {
        showInlineFeedback(
          'verify-feedback-box',
          'Email still shows unverified. Open the Firebase verification link sent to info@admin.apsana.com.np first.',
          'danger'
        );
      }
    } catch (error) {
      showInlineFeedback('verify-feedback-box', formatAuthError(error), 'danger');
    } finally {
      btn.disabled = false;
    }
  });

  const handleSignOut = async () => {
    cleanupListeners();
    setAuthMessages({});
    await signOut(auth);
  };

  document.getElementById('sign-out-btn').addEventListener('click', handleSignOut);
  document.getElementById('verify-signout-btn').addEventListener('click', handleSignOut);
  document.getElementById('denied-signout-btn').addEventListener('click', handleSignOut);
  document.getElementById('switch-account-btn').addEventListener('click', async () => {
    const deniedErr = document.getElementById('denied-error-box');
    deniedErr.classList.add('hidden');
    try {
      cleanupListeners();
      await signOut(auth);
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      deniedErr.textContent = formatAuthError(error);
      deniedErr.classList.remove('hidden');
    }
  });

  document.getElementById('order-search-input').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderOrdersList();
  });

  document.querySelectorAll('[data-order-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filterKey = btn.getAttribute('data-order-filter');
      document.querySelectorAll('[data-order-filter]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderOrdersList();
    });
  });

  document.querySelectorAll('[data-insp-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.getAttribute('data-insp-tab'));
    });
  });

  document.getElementById('status-update-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const order = getSelectedOrder();
    if (!order) return;

    const btn = document.getElementById('save-status-btn');
    const feedback = document.getElementById('status-save-feedback');
    const nextStatus = document.getElementById('status-select').value;
    const adminNotes = document.getElementById('admin-notes-input').value.trim().slice(0, 2000);

    btn.disabled = true;
    feedback.textContent = 'Saving...';

    const orderPath = `orders/${order.id}`;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        adminNotes,
        updatedAt: serverTimestamp(),
      });
      feedback.textContent = 'Saved.';
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, orderPath);
      } catch {
        feedback.textContent = 'Update failed.';
      }
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('delete-order-init-btn').addEventListener('click', () => {
    document.getElementById('delete-order-init-btn').classList.add('hidden');
    document.getElementById('delete-confirm-group').classList.remove('hidden');
  });

  document.getElementById('delete-order-cancel-btn').addEventListener('click', () => {
    document.getElementById('delete-confirm-group').classList.add('hidden');
    document.getElementById('delete-order-init-btn').classList.remove('hidden');
  });

  document.getElementById('delete-order-confirm-btn').addEventListener('click', async () => {
    const order = getSelectedOrder();
    if (!order) return;
    const btn = document.getElementById('delete-order-confirm-btn');
    btn.disabled = true;
    const orderPath = `orders/${order.id}`;
    try {
      await deleteDoc(doc(db, 'orders', order.id));
      state.selectedOrderId = null;
      showBanner(`Deleted order ${order.referenceId}.`, 'success');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, orderPath);
      } catch {
        showBanner('Unable to delete order. Verify admin rules.', 'danger');
      }
    } finally {
      btn.disabled = false;
    }
  });

  document.querySelectorAll('[data-msg-template]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyContactTemplate(getSelectedOrder(), btn.getAttribute('data-msg-template'));
    });
  });

  document.getElementById('contact-subject').addEventListener('input', updateContactActionLinks);
  document.getElementById('contact-message').addEventListener('input', updateContactActionLinks);

  document.getElementById('log-contact-btn').addEventListener('click', async () => {
    const order = getSelectedOrder();
    if (!order) return;
    const subject = document.getElementById('contact-subject').value.trim();
    const message = document.getElementById('contact-message').value.trim();
    if (!subject || !message) {
      showInlineFeedback('contact-feedback', 'Enter both subject and message first.', 'danger');
      return;
    }
    try {
      await logCommunication({
        type: 'email',
        subject,
        message,
        recipient: order.email,
        documentsIncluded: [],
        deliveryMethod: 'email_app',
      });
      showInlineFeedback('contact-feedback', 'Communication logged to order history.', 'success');
    } catch {
      showInlineFeedback('contact-feedback', 'Failed to write communication log.', 'danger');
    }
  });

  document.getElementById('contact-whatsapp-link').addEventListener('click', () => {
    const order = getSelectedOrder();
    if (!order) return;
    void logCommunication({
      type: 'whatsapp',
      subject: document.getElementById('contact-subject').value.trim() || 'WhatsApp Message',
      message: document.getElementById('contact-message').value.trim() || 'Opened WhatsApp chat',
      recipient: order.phone || order.email,
      documentsIncluded: [],
      deliveryMethod: 'whatsapp_link',
    }).catch(() => {});
  });

  document.querySelectorAll('[data-doc-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const order = getSelectedOrder();
      if (!order) return;
      const preset = btn.getAttribute('data-doc-preset');
      const docs = DOCUMENT_TEMPLATES[order.jurisdiction === 'UK' ? 'UK' : 'US'];
      state.selectedDocs.clear();
      if (preset === 'all') {
        docs.forEach((d) => state.selectedDocs.add(d.name));
      } else if (preset === 'company') {
        docs
          .filter((d) => d.category === 'Company Document')
          .forEach((d) => state.selectedDocs.add(d.name));
      } else if (preset === 'address') {
        docs
          .filter((d) => d.category === 'Address Proof')
          .forEach((d) => state.selectedDocs.add(d.name));
      }
      renderDocChecklist(order);
    });
  });

  document.getElementById('docs-subject').addEventListener('input', updateDocActionLinks);
  document.getElementById('docs-note').addEventListener('input', updateDocActionLinks);

  document.getElementById('mark-docs-sent-btn').addEventListener('click', async () => {
    const order = getSelectedOrder();
    if (!order) return;
    const selected = getSelectedDocumentNames();
    if (selected.length === 0) {
      showInlineFeedback('docs-feedback', 'Select at least one document first.', 'danger');
      return;
    }

    const btn = document.getElementById('mark-docs-sent-btn');
    btn.disabled = true;

    const subject = document.getElementById('docs-subject').value.trim();
    const note = document.getElementById('docs-note').value.trim();
    const orderPath = `orders/${order.id}`;

    try {
      await logCommunication({
        type: 'documents',
        subject,
        message: note,
        recipient: order.email,
        documentsIncluded: selected,
        deliveryMethod: 'email_app',
      });
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'documents_sent',
        sentDocumentsCount: (Number(order.sentDocumentsCount) || 0) + selected.length,
        updatedAt: serverTimestamp(),
      });
      showInlineFeedback(
        'docs-feedback',
        `Marked status as Documents Sent and logged ${selected.length} document(s).`,
        'success'
      );
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, orderPath);
      } catch {
        showInlineFeedback('docs-feedback', 'Unable to update document dispatch status.', 'danger');
      }
    } finally {
      btn.disabled = false;
    }
  });
}

onAuthStateChanged(auth, (user) => {
  void evaluateAdminUser(user);
});

bindEvents();
