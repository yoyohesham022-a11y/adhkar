const createForm = document.getElementById("createForm")
const signInForm = document.getElementById("signInForm")
const createTab = document.getElementById("createTab")
const signInTab = document.getElementById("signInTab")
const createStatus = document.getElementById("createStatus")
const signInStatus = document.getElementById("signInStatus")
const passwordIterations = 310000

function setAuthStatus(statusElement, message, isError = false) {
    statusElement.textContent = message
    statusElement.classList.toggle("is-error", isError)
}

function setAuthMode(mode) {
    const showSignIn = mode === "signin"
    createForm.hidden = showSignIn
    signInForm.hidden = !showSignIn
    createTab.classList.toggle("is-active", !showSignIn)
    signInTab.classList.toggle("is-active", showSignIn)
    createTab.setAttribute("aria-selected", String(!showSignIn))
    signInTab.setAttribute("aria-selected", String(showSignIn))
}

function readAccounts(key) {
    const savedAccounts = localStorage.getItem(key)
    const accounts = savedAccounts ? JSON.parse(savedAccounts) : []
    if (!Array.isArray(accounts)) throw new Error(`قائمة الحسابات ${key} ليست قائمة صالحة.`)
    return accounts.filter(account =>
        account && typeof account === "object" &&
        typeof account.name === "string" && typeof account.email === "string"
    )
}

function persistStorage(updates, removals = []) {
    const keys = new Set([...Object.keys(updates), ...removals])
    const previousValues = new Map()
    try {
        for (const key of keys) previousValues.set(key, localStorage.getItem(key))
        for (const [key, value] of Object.entries(updates)) {
            localStorage.setItem(key, value)
        }
        for (const key of removals) localStorage.removeItem(key)
    } catch (error) {
        for (const [key, value] of previousValues) {
            try {
                if (value === null) localStorage.removeItem(key)
                else localStorage.setItem(key, value)
            } catch (restoreError) {
                console.error(`مش قادرين نسترجع ${key} بعد فشل الحفظ.`, restoreError)
            }
        }
        throw error
    }
}

function normalizeEmail(email) {
    return email.trim().toLowerCase()
}

function isSameEmail(account, email) {
    return normalizeEmail(account.email || "") === email
}

function bytesToBase64(bytes) {
    let binary = ""
    bytes.forEach(byte => { binary += String.fromCharCode(byte) })
    return btoa(binary)
}

function base64ToBytes(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
        throw new Error("بيانات كلمة المرور المحفوظة مش صالحة.")
    }
    return Uint8Array.from(atob(value), character => character.charCodeAt(0))
}

async function derivePasswordHash(password, salt) {
    if (!window.isSecureContext || !window.crypto?.subtle) {
        throw new Error("تشفير كلمة المرور محتاج متصفح حديث واتصال آمن HTTPS.")
    }
    const keyMaterial = await window.crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(password),
        "PBKDF2",
        false,
        ["deriveBits"]
    )
    const hash = await window.crypto.subtle.deriveBits({
        name: "PBKDF2",
        salt,
        iterations: passwordIterations,
        hash: "SHA-256"
    }, keyMaterial, 256)
    return new Uint8Array(hash)
}

async function createPasswordCredentials(password) {
    const salt = window.crypto.getRandomValues(new Uint8Array(16))
    const hash = await derivePasswordHash(password, salt)
    return {
        passwordSalt: bytesToBase64(salt),
        passwordHash: bytesToBase64(hash)
    }
}

async function verifyPassword(account, password) {
    if (typeof account.passwordSalt === "string" && typeof account.passwordHash === "string") {
        const salt = base64ToBytes(account.passwordSalt)
        const expected = base64ToBytes(account.passwordHash)
        if (salt.length !== 16 || expected.length !== 32) return null
        const actual = await derivePasswordHash(password, salt)
        let difference = 0
        for (let index = 0; index < expected.length; index += 1) {
            difference |= expected[index] ^ actual[index]
        }
        return difference === 0 ? account : null
    }

    if (typeof account.pass !== "string" || account.pass !== password) return null
    const upgradedAccount = { ...account, ...await createPasswordCredentials(password) }
    delete upgradedAccount.pass
    return upgradedAccount
}

async function findMatchingAccount(accounts, email, password) {
    for (const account of accounts) {
        if (!isSameEmail(account, email)) continue
        const verifiedAccount = await verifyPassword(account, password)
        if (verifiedAccount) return verifiedAccount
    }
    return null
}

createTab.addEventListener("click", () => setAuthMode("create"))
signInTab.addEventListener("click", () => setAuthMode("signin"))

createForm.addEventListener("submit", async event => {
    event.preventDefault()
    const name = document.getElementById("name").value.trim()
    const email = normalizeEmail(document.getElementById("email").value)
    const password = document.getElementById("pass").value

    if (!name) {
        setAuthStatus(createStatus, "اكتب اسمك الأول.", true)
        document.getElementById("name").focus()
        return
    }
    if ([...password].length < 8 || !/[0-9]/.test(password)) {
        setAuthStatus(createStatus, "كلمة المرور لازم تكون ٨ حروف على الأقل وفيها رقم.", true)
        document.getElementById("pass").focus()
        return
    }

    const submitButton = createForm.querySelector('button[type="submit"]')
    submitButton.disabled = true
    setAuthStatus(createStatus, "بنأمّن كلمة المرور ونحفظ الحساب...")
    try {
        const accounts = readAccounts("userArray")
        const archivedAccounts = readAccounts("archivedAccounts")
        if (accounts.some(account => isSameEmail(account, email))) {
            setAuthMode("signin")
            document.getElementById("signInEmail").value = email
            setAuthStatus(signInStatus, "الإيميل ده مستخدم قبل كده. سجّل دخولك بدل ما تعمل حساب جديد.", true)
            return
        }
        if (archivedAccounts.some(account => isSameEmail(account, email))) {
            setAuthMode("signin")
            document.getElementById("signInEmail").value = email
            setAuthStatus(signInStatus, "الحساب ده متأرشف. سجّل دخولك عشان ترجع بياناتك.", true)
            return
        }

        const user = { name, email, ...await createPasswordCredentials(password) }
        accounts.push(user)
        persistStorage({
            userArray: JSON.stringify(accounts),
            currentUser: JSON.stringify(user),
            isCreated: "true"
        })
        window.location.href = "user.html"
    } catch (error) {
        console.error("حصلت مشكلة وإحنا بنعمل الحساب.", error)
        setAuthStatus(createStatus, error.message || "ما قدرناش نأمّن الحساب أو نحفظه. اتأكد من إعدادات المتصفح.", true)
    } finally {
        submitButton.disabled = false
    }
})

signInForm.addEventListener("submit", async event => {
    event.preventDefault()
    const email = normalizeEmail(document.getElementById("signInEmail").value)
    const password = document.getElementById("signInPassword").value

    const submitButton = signInForm.querySelector('button[type="submit"]')
    submitButton.disabled = true
    setAuthStatus(signInStatus, "بنتأكد من بيانات الدخول...")
    try {
        const accounts = readAccounts("userArray")
        const archivedAccounts = readAccounts("archivedAccounts")
        const activeAccount = await findMatchingAccount(accounts, email, password)
        const archivedAccount = activeAccount
            ? null
            : await findMatchingAccount(archivedAccounts, email, password)
        const user = activeAccount || archivedAccount

        if (!user) {
            setAuthStatus(signInStatus, "الإيميل أو كلمة المرور مش مظبوطين.", true)
            return
        }

        const updatedAccounts = activeAccount
            ? accounts.map(account => isSameEmail(account, email) ? activeAccount : account)
            : [...accounts, user]
        const updatedArchives = activeAccount
            ? archivedAccounts
            : archivedAccounts.filter(account => !isSameEmail(account, email))
        const updates = {
            userArray: JSON.stringify(updatedAccounts),
            currentUser: JSON.stringify(user),
            isCreated: "true"
        }
        const removals = []
        if (updatedArchives.length) updates.archivedAccounts = JSON.stringify(updatedArchives)
        else removals.push("archivedAccounts")
        persistStorage(updates, removals)
        window.location.href = "user.html"
    } catch (error) {
        console.error("حصلت مشكلة وإحنا بنسجل الدخول.", error)
        setAuthStatus(signInStatus, error.message || "مش قادرين نوصل لحساباتك المحفوظة. جرّب تاني.", true)
    } finally {
        submitButton.disabled = false
    }
})

const query = new URLSearchParams(window.location.search)
if (query.get("signin") === "1") {
    setAuthMode("signin")
    if (query.get("account") === "archive") {
        setAuthStatus(signInStatus, "حسابك اتأرشف وبياناتك محفوظة. سجّل دخولك عشان ترجّعه.")
    } else if (query.get("account") === "permanent") {
        setAuthStatus(signInStatus, "الحساب والبيانات اتمسحوا نهائيًا من الجهاز.")
    }
} else {
    setAuthMode("create")
}
