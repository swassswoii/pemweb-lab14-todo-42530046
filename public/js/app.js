const API_URL = '/api/tasks';

const taskForm = document.getElementById('taskForm');
const titleInput = document.getElementById('title');
const categoryInput = document.getElementById('category');
const priorityInput = document.getElementById('priority');
const dueDateInput = document.getElementById('due_date');

const taskContainer = document.getElementById('taskContainer');
const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');

const totalTasks = document.getElementById('totalTasks');
const activeTasks = document.getElementById('activeTasks');
const doneTasks = document.getElementById('doneTasks');

let tasks = [];

// Mengambil data tugas dari REST API
async function loadTasks() {
    try {
        const response = await fetch(API_URL);
        const result = await response.json();

        if (!response.ok || !result.sukses) {
            throw new Error(result.pesan || 'Gagal mengambil data tugas');
        }

        tasks = result.data;
        updateSummary();
        renderTasks();

    } catch (error) {
        taskContainer.innerHTML = `
            <p class="empty-message">
                Gagal memuat tugas: ${escapeHTML(error.message)}
            </p>
        `;
    }
}

// Mencegah teks pengguna dibaca sebagai HTML
function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => {
        const entities = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };

        return entities[character];
    });
}

// Memperbarui ringkasan tugas
function updateSummary() {
    totalTasks.textContent = tasks.length;

    activeTasks.textContent = tasks.filter(
        task => Number(task.is_done) === 0
    ).length;

    doneTasks.textContent = tasks.filter(
        task => Number(task.is_done) === 1
    ).length;
}

// Lab Challenge: mengecek tugas yang terlambat
function isOverdue(task) {
    if (!task.due_date || Number(task.is_done) === 1) {
        return false;
    }

    const now = new Date();

    const today =
        now.getFullYear() + '-' +
        String(now.getMonth() + 1).padStart(2, '0') + '-' +
        String(now.getDate()).padStart(2, '0');

    const dueDate = String(task.due_date).slice(0, 10);

    return dueDate < today;
}

// Menampilkan daftar tugas
function renderTasks() {
    const keyword = searchInput.value.toLowerCase();
    const status = statusFilter.value;

    const filteredTasks = tasks.filter(task => {
        const matchesSearch = task.title.toLowerCase().includes(keyword);

        const matchesStatus =
            status === 'all' ||
            (status === 'active' && Number(task.is_done) === 0) ||
            (status === 'done' && Number(task.is_done) === 1);

        return matchesSearch && matchesStatus;
    });

    if (filteredTasks.length === 0) {
        taskContainer.innerHTML = `
            <p class="empty-message">Tidak ada tugas ditemukan.</p>
        `;
        return;
    }

    taskContainer.innerHTML = filteredTasks.map(task => {
        const overdue = isOverdue(task);

        return `
            <div class="task-item ${Number(task.is_done) === 1 ? 'completed' : ''} ${overdue ? 'overdue' : ''}">
                <div class="task-info">
                    <h3>${escapeHTML(task.title)}</h3>

                    ${overdue ? '<span class="overdue-badge">TERLAMBAT</span>' : ''}

                    <p>Kategori: ${escapeHTML(task.category)}</p>
                    <p>Prioritas: ${escapeHTML(task.priority)}</p>
                    <p>Tenggat: ${escapeHTML(task.due_date || '-')}</p>
                    <p>Status: ${Number(task.is_done) === 1 ? 'Selesai' : 'Belum selesai'}</p>
                </div>

                <div class="task-actions">
                    <button class="btn-edit" data-action="edit" data-id="${task.id}">
                        Edit
                    </button>

                    <button data-action="toggle" data-id="${task.id}">
                        ${Number(task.is_done) === 1 ? 'Batalkan' : 'Selesaikan'}
                    </button>

                    <button class="btn-delete" data-action="delete" data-id="${task.id}">
                        Hapus
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

// Menambahkan tugas baru
taskForm.addEventListener('submit', async event => {
    event.preventDefault();

    const taskData = {
        title: titleInput.value.trim(),
        category: categoryInput.value,
        priority: priorityInput.value,
        due_date: dueDateInput.value || null
    };

    if (!taskData.title) {
        alert('Nama tugas wajib diisi.');
        return;
    }

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(taskData)
        });

        const result = await response.json();

        if (!response.ok || !result.sukses) {
            throw new Error(result.pesan || 'Gagal menambahkan tugas');
        }

        taskForm.reset();
        await loadTasks();
        alert('Tugas berhasil ditambahkan.');

    } catch (error) {
        alert(error.message);
    }
});

// Pencarian dan filter tugas
searchInput.addEventListener('input', renderTasks);
statusFilter.addEventListener('change', renderTasks);

// Menangani tombol Edit, Selesaikan, dan Hapus
taskContainer.addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]');

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;
    const task = tasks.find(item => String(item.id) === id);

    if (!task) return;

    try {
        if (action === 'edit') {
            const newTitle = prompt('Masukkan nama tugas baru:', task.title);

            if (newTitle === null) return;

            if (!newTitle.trim()) {
                alert('Nama tugas tidak boleh kosong.');
                return;
            }

            const response = await fetch(`${API_URL}/${id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    title: newTitle.trim(),
                    category: task.category,
                    priority: task.priority,
                    due_date: task.due_date,
                    is_done: Number(task.is_done)
                })
            });

            const result = await response.json();

            if (!response.ok || !result.sukses) {
                throw new Error(result.pesan || 'Gagal mengubah tugas');
            }

            alert('Tugas berhasil diperbarui.');
        }

        if (action === 'toggle') {
            const response = await fetch(`${API_URL}/${id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    title: task.title,
                    category: task.category,
                    priority: task.priority,
                    due_date: task.due_date,
                    is_done: Number(task.is_done) === 1 ? 0 : 1
                })
            });

            const result = await response.json();

            if (!response.ok || !result.sukses) {
                throw new Error(result.pesan || 'Gagal mengubah status tugas');
            }
        }

        if (action === 'delete') {
            if (!confirm('Yakin ingin menghapus tugas ini?')) return;

            const response = await fetch(`${API_URL}/${id}`, {
                method: 'DELETE'
            });

            const result = await response.json();

            if (!response.ok || !result.sukses) {
                throw new Error(result.pesan || 'Gagal menghapus tugas');
            }

            alert('Tugas berhasil dihapus.');
        }

        await loadTasks();

    } catch (error) {
        alert(error.message);
    }
});

// Memuat data ketika halaman pertama kali dibuka
loadTasks();