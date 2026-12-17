const backupStatus = document.getElementById("backupStatus")
const backupDialog = document.getElementById("backupDialog")
const backupForm = document.getElementById("backupDialogForm")
const backupFileInput = document.getElementById("backupFileInput")
const backupPassword = document.getElementById("backupPassword")
const backupPasswordConfirm = document.getElementById("backupPasswordConfirm")
const backupPasswordFields = document.getElementById("backupPasswordFields")
const backupConfirmPasswordGroup = document.getElementById("backupConfirmPasswordGroup")
const backupPreview = document.getElementById("backupPreview")
const backupDialogStatus = document.getElementById("backupDialogStatus")
const backupDialogSubmit = document.getElementById("backupDialogSubmit")
const backupDialogTitle = document.getElementById("backupDialogTitle")
const backupDialogDescription = document.getElementById("backupDialogDescription")
const backupIterations = 310000
const maximumBackupBytes = 10 * 1024 * 1024
const prayerIds = new Set(["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"])
const backupNumberFormat = new Intl.NumberFormat("ar-EG")
let activeAccount = null
let activeIdentity = ""
let dashboardStorageKey = ""
let dialogMode = ""
let pendingBackup = null

try {
    activeAccount = JSON.parse(localStorage.getItem("currentUser") || "null")
} catch (error) {
    console.error("مش قادرين نقرأ الحساب لتهيئة النسخة الاحتياطية.", error)
    setBackupStatus("مش قادرين نقرأ الحساب؛ ما بدأناش أي تغيير.", true)
}

if (activeAccount && typeof activeAccount === "object" && typeof activeAccount.name === "string") {
    activeIdentity = typeof activeAccount.email === "string" && activeAccount.email
        ? activeAccount.email
        : activeAccount.name
    dashboardStorageKey = `adhkar-dashboard-v1:${activeIdentity}`
    initializeBackupTools()
}

function initializeBackupTools() {
    document.getElementById("exportPlainBackup").addEventListener("click", exportPlainBackup)
    document.getElementById("exportEncryptedBackup").addEventListener("click", openEncryptedExport)
    document.getElementById("importBackupButton").addEventListener("click", () => backupFileInput.click())
    backupFileInput.addEventListener("change", importSelectedFile)
    backupForm.addEventListener("submit", handleBackupDialogSubmit)
    document.getElementById("cancelBackupButton").addEventListener("click", () => backupDialog.close())
    document.getElementById("cancelBackupTop").addEventListener("click", () => backupDialog.close())
    backupDialog.addEventListener("close", resetBackupDialog)
}

function readCurrentDashboard() {
    const stored = localStorage.getItem(dashboardStorageKey)
    if (!stored) {
        return {
            days: {},
            tasks: [
                { id: "morning-dhikr", text: "أذكار الصباح", completedOn: "" },
                { id: "quran-reading", text: "قراءة صفحة من القرآن", completedOn: "" },
                { id: "evening-dhikr", text: "أذكار المساء", completedOn: "" }
            ]
        }
    }
    return normalizeDashboardData(JSON.parse(stored))
}

function normalizeDashboardData(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        !value.days || typeof value.days !== "object" || Array.isArray(value.days) ||
        !Array.isArray(value.tasks) || value.tasks.length > 10000 ||
        Object.keys(value.days).length > 400) {
        throw new Error("شكل بيانات التقدم أو المهام غير صالح.")
    }

    const seenTaskIds = new Set()
    const tasks = value.tasks.map(task => {
        if (!task || typeof task !== "object" ||
            typeof task.id !== "string" || !task.id || task.id.length > 150 ||
            typeof task.text !== "string" || !task.text.trim() || task.text.length > 80 ||
            typeof task.completedOn !== "string" ||
            (task.completedOn && !/^\d{4}-\d{2}-\d{2}$/.test(task.completedOn)) ||
            seenTaskIds.has(task.id)) {
            throw new Error("فيه مهمة غير صالحة في النسخة الاحتياطية.")
        }
        seenTaskIds.add(task.id)
        return { id: task.id, text: task.text, completedOn: task.completedOn }
    })

    const days = {}
    for (const [date, stats] of Object.entries(value.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !stats || typeof stats !== "object" || Array.isArray(stats)) {
            throw new Error("فيه سجل يومي غير صالح في النسخة الاحتياطية.")
        }
        if (!Number.isSafeInteger(stats.dhikr) || stats.dhikr < 0 ||
            !Number.isSafeInteger(stats.pages) || stats.pages < 0 ||
            !Array.isArray(stats.prayed) || stats.prayed.some(prayer => !prayerIds.has(prayer)) ||
            new Set(stats.prayed).size !== stats.prayed.length ||
            (stats.challengeDone !== undefined && typeof stats.challengeDone !== "boolean")) {
            throw new Error("فيه إحصاءات يومية غير صالحة في النسخة الاحتياطية.")
        }
        days[date] = {
            dhikr: stats.dhikr,
            pages: stats.pages,
            prayed: [...stats.prayed],
            challengeDone: stats.challengeDone === true
        }
    }
    const normalized = { days, tasks }
    if (value.reminders !== undefined) {
        normalized.reminders = normalizeReminderSettings(value.reminders)
    }
    return normalized
}

function normalizeReminderSettings(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        typeof value.enabled !== "boolean" ||
        !isValidTime(value.morningTime) || !isValidTime(value.eveningTime)) {
        throw new Error("تفضيلات التذكير في النسخة غير صالحة.")
    }
    return {
        enabled: value.enabled,
        morningTime: value.morningTime,
        eveningTime: value.eveningTime
    }
}

function isValidTime(value) {
    return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
}

function readCurrentReminderSettings(dashboard) {
    if (dashboard.reminders === undefined) {
        return { enabled: false, morningTime: "05:00", eveningTime: "21:00" }
    }
    return normalizeReminderSettings(dashboard.reminders)
}

function createBackupPayload() {
    const dashboard = readCurrentDashboard()
    return {
        format: "adhkar-backup",
        version: 1,
        createdAt: new Date().toISOString(),
        account: {
            email: typeof activeAccount.email === "string" ? activeAccount.email.trim().toLowerCase() : "",
            name: activeAccount.name
        },
        dashboard: { days: dashboard.days, tasks: dashboard.tasks },
        reminders: readCurrentReminderSettings(dashboard)
    }
}

function exportPlainBackup() {
    try {
        const payload = createBackupPayload()
        downloadBackup(JSON.stringify(payload, null, 2), "json")
        setBackupStatus("اتحفظت نسخة JSON على جهازك. الملف غير مشفّر؛ احتفظ بيه في مكان آمن.")
    } catch (error) {
        console.error("مش قادرين نجهز نسخة JSON.", error)
        setBackupStatus(error.message || "مش قادرين نجهز النسخة الاحتياطية.", true)
    }
}

function openEncryptedExport() {
    if (!window.isSecureContext || !window.crypto?.subtle) {
        setBackupStatus("تشفير النسخة محتاج متصفحًا حديثًا ورابط HTTPS.", true)
        return
    }
    dialogMode = "encrypted-export"
    backupDialogTitle.textContent = "إنشاء نسخة مشفّرة"
    backupDialogDescription.textContent = "اختار كلمة مرور من ١٠ أحرف على الأقل. مش هنحفظها؛ لو نسيتها مش هتقدر تفتح النسخة."
    backupPasswordFields.hidden = false
    backupConfirmPasswordGroup.hidden = false
    backupPassword.required = true
    backupPasswordConfirm.required = true
    backupDialogSubmit.textContent = "أنشئ النسخة"
    openBackupDialog()
}

async function importSelectedFile(event) {
    const file = event.target.files?.[0]
    backupFileInput.value = ""
    if (!file) return
    if (file.size > maximumBackupBytes) {
        setBackupStatus("الملف أكبر من ١٠ ميجابايت. اختار نسخة أصغر.", true)
        return
    }

    try {
        const contents = await file.text()
        const parsed = JSON.parse(contents)
        if (parsed?.format !== "adhkar-backup" || parsed?.version !== 1) {
            throw new Error("الملف مش نسخة احتياطية صالحة من أذكار.")
        }
        if (parsed.encrypted === true) {
            if (!window.isSecureContext || !window.crypto?.subtle) {
                throw new Error("فك تشفير النسخة محتاج متصفحًا حديثًا ورابط HTTPS.")
            }
            pendingBackup = parsed
            dialogMode = "encrypted-import"
            backupDialogTitle.textContent = "افتح النسخة المشفّرة"
            backupDialogDescription.textContent = "اكتب كلمة المرور اللي استخدمتها وقت إنشاء النسخة."
            backupPasswordFields.hidden = false
            backupConfirmPasswordGroup.hidden = true
            backupPassword.required = true
            backupPasswordConfirm.required = false
            backupDialogSubmit.textContent = "افتح النسخة"
            openBackupDialog()
            return
        }
        showBackupPreview(validateBackupPayload(parsed))
    } catch (error) {
        console.error("مش قادرين نقرأ النسخة الاحتياطية.", error)
        setBackupStatus(error.message || "الملف تالف أو مش مدعوم.", true)
    }
}

function validateBackupPayload(payload) {
    if (!payload || payload.format !== "adhkar-backup" || payload.version !== 1 ||
        !payload.account || typeof payload.account !== "object" ||
        typeof payload.account.name !== "string" ||
        (typeof payload.account.email !== "string" && payload.account.email !== undefined)) {
        throw new Error("معلومات النسخة الاحتياطية ناقصة أو غير صالحة.")
    }

    const backupEmail = typeof payload.account.email === "string"
        ? payload.account.email.trim().toLowerCase()
        : ""
    const currentEmail = typeof activeAccount.email === "string"
        ? activeAccount.email.trim().toLowerCase()
        : ""
    const accountsMatch = backupEmail && currentEmail
        ? backupEmail === currentEmail
        : payload.account.name === activeAccount.name
    if (!accountsMatch) {
        throw new Error("النسخة دي لحساب تاني. افتح الحساب المطابق قبل الاستعادة.")
    }

    const dashboard = normalizeDashboardData(payload.dashboard)
    const reminders = payload.reminders === null || payload.reminders === undefined
        ? null
        : normalizeReminderSettings(payload.reminders)
    const createdAt = typeof payload.createdAt === "string" && Number.isFinite(Date.parse(payload.createdAt))
        ? payload.createdAt
        : ""
    return { dashboard, reminders, createdAt }
}

function showBackupPreview(validatedBackup) {
    pendingBackup = validatedBackup
    dialogMode = "restore"
    backupDialogTitle.textContent = "راجع بيانات النسخة"
    backupDialogDescription.textContent = "هتتبدل المهام والتقدم المحفوظ للحساب الحالي بعد تأكيدك. كلمة المرور وبيانات تسجيل الدخول مش هتتغير."
    backupPasswordFields.hidden = true
    backupPassword.required = false
    backupPasswordConfirm.required = false
    const taskCount = backupNumberFormat.format(validatedBackup.dashboard.tasks.length)
    const dayCount = backupNumberFormat.format(Object.keys(validatedBackup.dashboard.days).length)
    const date = validatedBackup.createdAt
        ? new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(validatedBackup.createdAt))
        : "غير محدد"
    backupPreview.hidden = false
    backupPreview.textContent = `تاريخ النسخة: ${date} · ${taskCount} مهمة · ${dayCount} يومًا محفوظًا${validatedBackup.reminders ? " · تفضيلات التذكير" : ""}.`
    backupDialogSubmit.textContent = "استعد النسخة"
    backupDialogStatus.textContent = ""
    backupDialogStatus.classList.remove("is-error")
    openBackupDialog()
}

async function handleBackupDialogSubmit(event) {
    event.preventDefault()
    backupDialogSubmit.disabled = true
    backupDialogStatus.textContent = ""
    backupDialogStatus.classList.remove("is-error")
    try {
        if (dialogMode === "encrypted-export") {
            await exportEncryptedBackup()
        } else if (dialogMode === "encrypted-import") {
            await decryptPendingBackup()
        } else if (dialogMode === "restore") {
            restorePendingBackup()
        }
    } catch (error) {
        console.error("حصلت مشكلة أثناء تجهيز النسخة أو استعادتها.", error)
        setDialogStatus(error.message || "ما قدرناش نكمل العملية. بياناتك الحالية لسه محفوظة.", true)
    } finally {
        backupDialogSubmit.disabled = false
    }
}

async function exportEncryptedBackup() {
    const password = backupPassword.value
    if ([...password].length < 10) throw new Error("كلمة المرور لازم تكون ١٠ أحرف على الأقل.")
    if (password !== backupPasswordConfirm.value) throw new Error("كلمتا المرور مش متطابقتين.")

    const payload = createBackupPayload()
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const key = await deriveBackupKey(password, salt)
    const data = new TextEncoder().encode(JSON.stringify(payload))
    const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data)
    const envelope = {
        format: "adhkar-backup",
        version: 1,
        encrypted: true,
        algorithm: "AES-GCM",
        keyDerivation: "PBKDF2-SHA-256",
        iterations: backupIterations,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(encrypted))
    }
    downloadBackup(JSON.stringify(envelope, null, 2), "encrypted")
    backupDialog.close()
    setBackupStatus("اتحفظت نسخة مشفّرة على جهازك. افتحها بكلمة المرور اللي اخترتها.")
}

async function decryptPendingBackup() {
    const envelope = pendingBackup
    if (!envelope || envelope.algorithm !== "AES-GCM" ||
        envelope.keyDerivation !== "PBKDF2-SHA-256" ||
        !Number.isSafeInteger(envelope.iterations) ||
        envelope.iterations < 100000 || envelope.iterations > 1000000) {
        throw new Error("إعدادات التشفير في الملف غير مدعومة أو غير صالحة.")
    }
    const salt = base64ToBytes(envelope.salt)
    const iv = base64ToBytes(envelope.iv)
    const ciphertext = base64ToBytes(envelope.ciphertext)
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) {
        throw new Error("بيانات التشفير في الملف غير مكتملة.")
    }

    let decrypted
    try {
        const key = await deriveBackupKey(backupPassword.value, salt, envelope.iterations)
        decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext)
    } catch {
        throw new Error("كلمة المرور غير صحيحة أو النسخة تالفة.")
    }
    let payload
    try {
        payload = JSON.parse(new TextDecoder().decode(decrypted))
    } catch {
        throw new Error("محتوى النسخة المشفّرة غير صالح.")
    }
    showBackupPreview(validateBackupPayload(payload))
}

function restorePendingBackup() {
    if (!pendingBackup) throw new Error("مفيش نسخة جاهزة للاستعادة.")
    const dashboard = { ...pendingBackup.dashboard }
    if (pendingBackup.reminders) {
        dashboard.reminders = pendingBackup.reminders
    }
    try {
        if (!pendingBackup.reminders) {
            const existing = localStorage.getItem(dashboardStorageKey)
            if (existing) {
                const existingDashboard = JSON.parse(existing)
                if (existingDashboard?.reminders !== undefined) {
                    dashboard.reminders = normalizeReminderSettings(existingDashboard.reminders)
                }
            }
        }
        localStorage.setItem(dashboardStorageKey, JSON.stringify(dashboard))
    } catch (error) {
        console.error("تعذّرت استعادة النسخة أو قراءة البيانات الحالية.", error)
        throw new Error("تعذّرت الاستعادة؛ بياناتك السابقة لم تُستبدل. راجع مساحة التخزين وصحة بيانات الحساب.")
    }

    backupDialog.close()
    setBackupStatus("اتستعادت النسخة. ارجع للوحة يومك عشان تشوف التقدم والمهام.")
}

async function deriveBackupKey(password, salt, iterations = backupIterations) {
    const material = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(password),
        "PBKDF2",
        false,
        ["deriveKey"]
    )
    return crypto.subtle.deriveKey({
        name: "PBKDF2",
        salt,
        iterations,
        hash: "SHA-256"
    }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
}

function bytesToBase64(bytes) {
    let binary = ""
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
    }
    return btoa(binary)
}

function base64ToBytes(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
        throw new Error("بيانات التشفير في الملف غير صالحة.")
    }
    return Uint8Array.from(atob(value), character => character.charCodeAt(0))
}

function downloadBackup(contents, type) {
    const blob = new Blob([contents], { type: "application/json;charset=utf-8" })
    if (blob.size > maximumBackupBytes) {
        throw new Error("حجم النسخة أكبر من ١٠ ميجابايت. قلّل المهام أو سجلات التقدم قبل التصدير.")
    }
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = `adhkar-backup-${new Date().toISOString().slice(0, 10)}-${type}.json`
    anchor.hidden = true
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function openBackupDialog() {
    backupDialogStatus.textContent = ""
    backupDialogStatus.classList.remove("is-error")
    backupPassword.value = ""
    backupPasswordConfirm.value = ""
    if (typeof backupDialog.showModal !== "function") {
        setBackupStatus("المتصفح مش بيدعم نافذة النسخ الاحتياطي. جرّب متصفحًا أحدث.", true)
        return
    }
    if (!backupDialog.open) backupDialog.showModal()
    if (!backupPasswordFields.hidden) backupPassword.focus()
    else backupDialogSubmit.focus()
}

function resetBackupDialog() {
    dialogMode = ""
    pendingBackup = null
    backupPassword.value = ""
    backupPasswordConfirm.value = ""
    backupPassword.required = false
    backupPasswordConfirm.required = false
    backupPasswordFields.hidden = true
    backupConfirmPasswordGroup.hidden = false
    backupPreview.hidden = true
    backupPreview.textContent = ""
    backupDialogStatus.textContent = ""
    backupDialogStatus.classList.remove("is-error")
}

function setDialogStatus(message, isError = false) {
    backupDialogStatus.textContent = message
    backupDialogStatus.classList.toggle("is-error", isError)
}

function setBackupStatus(message, isError = false) {
    if (!backupStatus) return
    backupStatus.textContent = message
    backupStatus.classList.toggle("is-error", isError)
}

