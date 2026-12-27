require('dotenv').config();

const path = require('path');
const express = require('express');
const db = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

const ALLOWED_CATEGORIES = ['Kuliah', 'Praktikum', 'Proyek UAS', 'Pribadi'];
const ALLOWED_PRIORITIES = ['Tinggi', 'Sedang', 'Rendah'];

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const parseValidId = (rawId) => {
    const id = Number(rawId);
    return Number.isInteger(id) && id > 0 ? id : null;
};

const normalizeDate = (rawDate) => {
    if (rawDate === undefined || rawDate === null || String(rawDate).trim() === '') return null;
    const str = String(rawDate).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : undefined;
};

const getTaskSummary = async () => {
    const [rows] = await db.execute(`
        SELECT
            COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN is_done = 0 THEN 1 ELSE 0 END), 0) AS active,
            COALESCE(SUM(CASE WHEN is_done = 1 THEN 1 ELSE 0 END), 0) AS done
        FROM tasks
    `);

    return {
        total: Number(rows[0].total),
        active: Number(rows[0].active),
        done: Number(rows[0].done)
    };
};

// GET: Semua tugas
app.get('/api/tasks', async (req, res) => {
    try {
        const q = (req.query.q || '').trim();
        const status = (req.query.status || 'all').toLowerCase();

        const conditions = [];
        const params = [];

        if (q) {
            conditions.push('(title LIKE ? OR category LIKE ?)');
            params.push(`%${q}%`, `%${q}%`);
        }

        if (status === 'active') {
            conditions.push('is_done = ?');
            params.push(0);
        } else if (status === 'done') {
            conditions.push('is_done = ?');
            params.push(1);
        } else if (status !== 'all') {
            return res.status(400).json({
                sukses: false,
                pesan: 'Filter status tidak valid.'
            });
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const [rows] = await db.execute(`
            SELECT id, title, category, priority, due_date, is_done, created_at
            FROM tasks
            ${whereClause}
            ORDER BY is_done ASC, created_at DESC, id DESC
        `, params);

        const summary = await getTaskSummary();

        res.status(200).json({
            sukses: true,
            pesan: 'Daftar tugas berhasil dimuat.',
            total: rows.length,
            summary,
            data: rows
        });
    } catch (err) {
        console.error('GET /api/tasks:', err);
        res.status(500).json({
            sukses: false,
            pesan: 'Gagal memuat data tugas dari server.'
        });
    }
});

// GET: Detail tugas
app.get('/api/tasks/:id', async (req, res) => {
    const id = parseValidId(req.params.id);

    if (!id) {
        return res.status(400).json({
            sukses: false,
            pesan: 'ID tugas tidak valid.'
        });
    }

    try {
        const [rows] = await db.execute(
            'SELECT id, title, category, priority, due_date, is_done, created_at FROM tasks WHERE id = ?',
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                sukses: false,
                pesan: `Tugas dengan ID ${id} tidak ditemukan.`
            });
        }

        res.status(200).json({
            sukses: true,
            data: rows[0]
        });
    } catch (err) {
        console.error('GET /api/tasks/:id:', err);
        res.status(500).json({
            sukses: false,
            pesan: 'Gagal mengambil detail tugas.'
        });
    }
});

// POST: Tambah tugas
app.post('/api/tasks', async (req, res) => {
    const title = typeof req.body.title === 'string'
        ? req.body.title.trim()
        : '';

    const category = req.body.category || 'Kuliah';
    const priority = req.body.priority || 'Sedang';
    const dueDate = normalizeDate(req.body.due_date);

    if (title.length < 3 || title.length > 150) {
        return res.status(400).json({
            sukses: false,
            pesan: 'Judul tugas wajib diisi (3–150 karakter).'
        });
    }

    if (!ALLOWED_CATEGORIES.includes(category)) {
        return res.status(400).json({
            sukses: false,
            pesan: 'Kategori tidak valid.'
        });
    }

    if (!ALLOWED_PRIORITIES.includes(priority)) {
        return res.status(400).json({
            sukses: false,
            pesan: 'Prioritas tidak valid.'
        });
    }

    if (dueDate === undefined) {
        return res.status(400).json({
            sukses: false,
            pesan: 'Format tenggat waktu harus YYYY-MM-DD.'
        });
    }

    try {
        const [result] = await db.execute(
            'INSERT INTO tasks (title, category, priority, due_date) VALUES (?, ?, ?, ?)',
            [title, category, priority, dueDate]
        );

        const [rows] = await db.execute(
            'SELECT id, title, category, priority, due_date, is_done, created_at FROM tasks WHERE id = ?',
            [result.insertId]
        );

        res.status(201).json({
            sukses: true,
            pesan: 'Tugas baru berhasil ditambahkan.',
            data: rows[0]
        });
    } catch (err) {
        console.error('POST /api/tasks:', err);
        res.status(500).json({
            sukses: false,
            pesan: 'Gagal menyimpan tugas baru ke basis data.'
        });
    }
});

// PUT: Edit tugas dan status
app.put('/api/tasks/:id', async (req, res) => {
    const id = parseValidId(req.params.id);

    if (!id) {
        return res.status(400).json({
            sukses: false,
            pesan: 'ID tugas tidak valid.'
        });
    }

    try {
        const [existingRows] = await db.execute(
            'SELECT * FROM tasks WHERE id = ?',
            [id]
        );

        if (existingRows.length === 0) {
            return res.status(404).json({
                sukses: false,
                pesan: `Tugas dengan ID ${id} tidak ditemukan.`
            });
        }

        const current = existingRows[0];

        const title = req.body.title !== undefined
            ? (typeof req.body.title === 'string' ? req.body.title.trim() : '')
            : current.title;

        const category = req.body.category !== undefined
            ? req.body.category
            : current.category;

        const priority = req.body.priority !== undefined
            ? req.body.priority
            : current.priority;

        const dueDate = req.body.due_date !== undefined
            ? normalizeDate(req.body.due_date)
            : current.due_date;

        const isDone = req.body.is_done !== undefined
            ? (req.body.is_done ? 1 : 0)
            : current.is_done;

        if (title.length < 3 || title.length > 150) {
            return res.status(400).json({
                sukses: false,
                pesan: 'Judul tugas wajib 3–150 karakter.'
            });
        }

        if (
            !ALLOWED_CATEGORIES.includes(category) ||
            !ALLOWED_PRIORITIES.includes(priority)
        ) {
            return res.status(400).json({
                sukses: false,
                pesan: 'Kategori atau prioritas tidak valid.'
            });
        }

        if (dueDate === undefined) {
            return res.status(400).json({
                sukses: false,
                pesan: 'Format tenggat waktu harus YYYY-MM-DD.'
            });
        }

        await db.execute(
            'UPDATE tasks SET title = ?, category = ?, priority = ?, due_date = ?, is_done = ? WHERE id = ?',
            [title, category, priority, dueDate, isDone, id]
        );

        const [updatedRows] = await db.execute(
            'SELECT id, title, category, priority, due_date, is_done, created_at FROM tasks WHERE id = ?',
            [id]
        );

        res.status(200).json({
            sukses: true,
            pesan: 'Tugas berhasil diperbarui.',
            data: updatedRows[0]
        });
    } catch (err) {
        console.error('PUT /api/tasks/:id:', err);
        res.status(500).json({
            sukses: false,
            pesan: 'Gagal memperbarui tugas.'
        });
    }
});

// DELETE: Hapus tugas
app.delete('/api/tasks/:id', async (req, res) => {
    const id = parseValidId(req.params.id);

    if (!id) {
        return res.status(400).json({
            sukses: false,
            pesan: 'ID tugas tidak valid.'
        });
    }

    try {
        const [result] = await db.execute(
            'DELETE FROM tasks WHERE id = ?',
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                sukses: false,
                pesan: `Tugas dengan ID ${id} tidak ditemukan.`
            });
        }

        res.status(200).json({
            sukses: true,
            pesan: 'Tugas berhasil dihapus.'
        });
    } catch (err) {
        console.error('DELETE /api/tasks/:id:', err);
        res.status(500).json({
            sukses: false,
            pesan: 'Gagal menghapus tugas.'
        });
    }
});

// Error JSON rusak
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.type === 'entity.parse.failed') {
        return res.status(400).json({
            sukses: false,
            pesan: 'Format JSON tidak valid.'
        });
    }
    next(err);
});

// API tidak ditemukan
app.use('/api', (req, res) => {
    res.status(404).json({
        sukses: false,
        pesan: 'Endpoint API tidak ditemukan.'
    });
});

app.listen(PORT, () => {
    console.log(`Server TaskFlow aktif di http://localhost:${PORT}`);
});