const accountPage = document.getElementById("accountPage")
const accountPrompt = document.getElementById("accountPrompt")
const accountList = document.getElementById("accountList")
const numberFormat = new Intl.NumberFormat("ar-EG")
let currentUser = null

try {
    currentUser = JSON.parse(localStorage.getItem("currentUser") || "null")
} catch (error) {
    console.error("مش قادرين نقرأ بيانات الحساب المحفوظة.", error)
}

if (!currentUser || typeof currentUser !== "object" || typeof currentUser.name !== "string") {
    accountPrompt.hidden = false
} else {
    initializeAccountPage()
}

function initializeAccountPage() {
    const formStatus = document.getElementById("formStatus")
    const deleteAccountButton = document.getElementById("deleteAccountButton")
    const deleteDialog = document.getElementById("deleteAccountDialog")
    const cancelDeleteButtons = [
        document.getElementById("cancelDeleteTop"),
        document.getElementById("cancelDeleteButton")
    ]
    let accounts = []
    let canEditAccounts = true
    const storedAccounts = localStorage.getItem("userArray")

    if (storedAccounts) {
        try {
            const parsedAccounts = JSON.parse(storedAccounts)
            if (!Array.isArray(parsedAccounts)) throw new Error("قائمة الحسابات المحفوظة ليست قائمة صالحة.")
            accounts = parsedAccounts.filter(account =>
                account && typeof account === "object" && typeof account.name === "string"
            )
        } catch (error) {
            console.error("مش قادرين نقرأ الحسابات المحفوظة.", error)
            canEditAccounts = false
            setStatus("مش قادرين نقرأ الحسابات، فعشان نحافظ على بياناتك وقفنا التعديل مؤقتًا.", true)
        }
    }

    const activeAccountIndex = accounts.findIndex(account => isSameAccount(account, currentUser))
    if (activeAccountIndex >= 0) {
        currentUser = { ...accounts[activeAccountIndex], ...currentUser }
        accounts[activeAccountIndex] = { ...accounts[activeAccountIndex], ...currentUser }
    } else {
        accounts.unshift(currentUser)
    }

    accountPage.hidden = false
    document.getElementById("nameInput").value = currentUser.name
    document.getElementById("emailInput").value = currentUser.email || "مفيش إيميل مسجل"
    renderAvatar(document.getElementById("avatarPreview"), currentUser, true)
    renderAccounts()

    if (!canEditAccounts) {
        document.getElementById("nameInput").disabled = true
        document.getElementById("avatarInput").disabled = true
        document.querySelector("#profileForm .save-button").disabled = true
        deleteAccountButton.disabled = true
    }

    function setStatus(message, isError = false) {
        formStatus.textContent = message
        formStatus.classList.toggle("is-error", isError)
    }

    deleteAccountButton.addEventListener("click", () => deleteDialog.showModal())
    cancelDeleteButtons.forEach(button => button.addEventListener("click", () => deleteDialog.close()))
    deleteDialog.addEventListener("click", event => {
        if (event.target === deleteDialog) deleteDialog.close()
    })
    deleteDialog.querySelectorAll("[data-delete-mode]").forEach(button => {
        button.addEventListener("click", () => deleteCurrentAccount(button.dataset.deleteMode))
    })

    function saveAccountChanges(updatedUser, successMessage) {
        if (!canEditAccounts) return false
        const index = accounts.findIndex(account => isSameAccount(account, currentUser))
        const updatedAccounts = [...accounts]
        if (index >= 0) updatedAccounts[index] = { ...updatedAccounts[index], ...updatedUser }
        else updatedAccounts.unshift(updatedUser)

        const previousAccounts = localStorage.getItem("userArray")
        const previousCurrentUser = localStorage.getItem("currentUser")
        try {
            localStorage.setItem("userArray", JSON.stringify(updatedAccounts))
            localStorage.setItem("currentUser", JSON.stringify(updatedUser))
        } catch (error) {
            console.error("حصلت مشكلة وإحنا بنحفظ تغييرات الحساب.", error)
            try {
                restoreStorageValue("userArray", previousAccounts)
                restoreStorageValue("currentUser", previousCurrentUser)
            } catch (restoreError) {
                console.error("مش قادرين نسترجع بيانات الحساب بعد فشل الحفظ.", restoreError)
            }
            setStatus("مش قادرين نحفظ التغييرات. اتأكد إن فيه مساحة كفاية على جهازك.", true)
            return false
        }

        currentUser = updatedUser
        accounts = updatedAccounts
        renderAccounts()
        setStatus(successMessage)
        return true
    }

    function deleteCurrentAccount(mode) {
        if (!canEditAccounts || !["archive", "permanent"].includes(mode)) return

        let archivedAccounts = []
        try {
            const savedArchives = localStorage.getItem("archivedAccounts")
            const parsedArchives = savedArchives ? JSON.parse(savedArchives) : []
            if (!Array.isArray(parsedArchives)) throw new Error("قائمة الحسابات المؤرشفة ليست قائمة صالحة.")
            archivedAccounts = parsedArchives.filter(account =>
                account && typeof account === "object" && typeof account.name === "string"
            )
        } catch (error) {
            console.error("مش قادرين نقرأ الحسابات المؤرشفة.", error)
            setStatus("مش قادرين نقرأ البيانات المؤرشفة، فوقفنا الحذف حفاظًا عليها.", true)
            deleteDialog.close()
            return
        }

        const updatedAccounts = accounts.filter(account => !isSameAccount(account, currentUser))
        const updatedArchives = archivedAccounts.filter(account => !isSameAccount(account, currentUser))
        if (mode === "archive") updatedArchives.push(currentUser)

        const identity = typeof currentUser.email === "string" && currentUser.email
            ? currentUser.email
            : currentUser.name
        const dashboardKey = `adhkar-dashboard-v1:${identity}`
        const prayerLocationKey = `${dashboardKey}:prayer-location`
        const affectedKeys = [
            "userArray",
            "archivedAccounts",
            "currentUser",
            "isCreated",
            dashboardKey,
            prayerLocationKey
        ]
        let previousValues
        try {
            previousValues = new Map(affectedKeys.map(key => [key, localStorage.getItem(key)]))
        } catch (error) {
            console.error("مش قادرين نجهز حذف الحساب بأمان.", error)
            setStatus("مش قادرين نوصل للتخزين على الجهاز. ما اتحذفش أي حساب.", true)
            deleteDialog.close()
            return
        }

        const nextAccount = updatedAccounts[0] || null
        try {
            localStorage.setItem("userArray", JSON.stringify(updatedAccounts))
            if (updatedArchives.length) {
                localStorage.setItem("archivedAccounts", JSON.stringify(updatedArchives))
            } else {
                localStorage.removeItem("archivedAccounts")
            }

            if (mode === "permanent") {
                localStorage.removeItem(dashboardKey)
                localStorage.removeItem(prayerLocationKey)
            }
            if (nextAccount) {
                localStorage.setItem("currentUser", JSON.stringify(nextAccount))
                localStorage.setItem("isCreated", "true")
            } else {
                localStorage.removeItem("currentUser")
                localStorage.removeItem("isCreated")
            }
        } catch (error) {
            console.error("حصلت مشكلة وإحنا بنحذف الحساب.", error)
            for (const [key, value] of previousValues) {
                try {
                    restoreStorageValue(key, value)
                } catch (restoreError) {
                    console.error(`مش قادرين نسترجع ${key} بعد فشل الحذف.`, restoreError)
                }
            }
            setStatus("ما قدرناش نكمّل الحذف. بياناتك القديمة لسه محفوظة.", true)
            deleteDialog.close()
            return
        }

        deleteDialog.close()
        if (nextAccount) {
            window.location.href = "user.html"
            return
        }
        window.location.href = `create.html?signin=1&account=${mode}`
    }

    document.getElementById("profileForm").addEventListener("submit", event => {
        event.preventDefault()
        const name = document.getElementById("nameInput").value.trim()
        if (!name) {
            setStatus("اكتب اسمك الأول قبل ما تحفظ.", true)
            document.getElementById("nameInput").focus()
            return
        }
        if (saveAccountChanges({ ...currentUser, name }, "اسمك اتحفظ بنجاح.")) {
            document.getElementById("nameInput").value = name
        }
    })

    document.getElementById("avatarInput").addEventListener("change", async event => {
        const file = event.target.files?.[0]
        if (!file) return
        if (file.type && !file.type.startsWith("image/")) {
            setStatus("اختر ملف صورة صالحًا.", true)
            event.target.value = ""
            return
        }
        if (file.size > 5 * 1024 * 1024) {
            setStatus("الصورة كبيرة. اختر صورة أصغر من ٥ ميجابايت.", true)
            event.target.value = ""
            return
        }

        setStatus("بنجهز الصورة...")
        try {
            const avatar = await resizeAvatar(file)
            if (saveAccountChanges({ ...currentUser, avatar }, "صورتك الشخصية اتحدّثت.")) {
                renderAvatar(document.getElementById("avatarPreview"), currentUser, true)
            }
        } catch (error) {
            console.error("مش قادرين نجهز الصورة الشخصية.", error)
            setStatus("مش قادرين نفتح الصورة دي. جرّب صورة تانية.", true)
        } finally {
            event.target.value = ""
        }
    })

    accountList.addEventListener("click", event => {
        const button = event.target.closest("[data-account-index]")
        if (!button) return
        const account = accounts[Number(button.dataset.accountIndex)]
        if (!account) return
        if (isSameAccount(account, currentUser)) {
            setStatus("ده الحساب المفتوح دلوقتي.")
            return
        }
        try {
            localStorage.setItem("currentUser", JSON.stringify(account))
            window.location.href = "user.html"
        } catch (error) {
            console.error("مش قادرين نبدّل للحساب اللي اخترته.", error)
            setStatus("مش قادرين نفتح الحساب ده. اتأكد إن فيه مساحة تخزين كفاية.", true)
        }
    })

    function renderAccounts() {
        accountList.replaceChildren()
        document.getElementById("accountCount").textContent =
            `${numberFormat.format(accounts.length)} ${accounts.length === 1 ? "حساب" : "حسابات"}`

        if (accounts.length === 0) {
            const emptyMessage = document.createElement("li")
            emptyMessage.className = "account-empty"
            emptyMessage.textContent = "لسه مفيش حسابات محفوظة."
            accountList.append(emptyMessage)
            return
        }

        accounts.forEach((account, index) => {
            const item = document.createElement("li")
            const button = document.createElement("button")
            const isActive = isSameAccount(account, currentUser)
            button.type = "button"
            button.className = `account-switch${isActive ? " is-active" : ""}`
            button.dataset.accountIndex = String(index)
            button.setAttribute("aria-label", `بدّل لحساب ${account.name}`)
            if (isActive) button.setAttribute("aria-current", "true")

            const avatar = document.createElement("span")
            avatar.className = "account-avatar"
            renderAvatar(avatar, account)
            const copy = document.createElement("span")
            copy.className = "account-copy"
            const name = document.createElement("strong")
            name.textContent = account.name
            const email = document.createElement("small")
            email.textContent = account.email || "مفيش إيميل مسجل"
            copy.append(name, email)
            button.append(avatar, copy)

            if (isActive) {
                const activeBadge = document.createElement("span")
                activeBadge.className = "active-badge"
                activeBadge.textContent = "الحساب الحالي"
                button.append(activeBadge)
            } else {
                const switchIcon = document.createElement("span")
                switchIcon.className = "switch-icon"
                switchIcon.innerHTML = '<i class="fa-solid fa-arrow-left" aria-hidden="true"></i>'
                button.append(switchIcon)
            }
            item.append(button)
            accountList.append(item)
        })
    }
}

function renderAvatar(container, user, large = false) {
    container.replaceChildren()
    if (large) container.classList.add("is-large")
    const avatar = typeof user.avatar === "string" && user.avatar.startsWith("data:image/")
        ? user.avatar
        : ""

    if (avatar) {
        const image = document.createElement("img")
        image.alt = ""
        image.src = avatar
        image.onerror = () => {
            const initial = document.createElement("span")
            initial.textContent = user.name.trim().charAt(0).toUpperCase()
            container.replaceChildren(initial)
        }
        container.append(image)
        return
    }

    const initial = document.createElement("span")
    initial.textContent = user.name.trim().charAt(0).toUpperCase()
    container.append(initial)
}

function resizeAvatar(file) {
    return new Promise((resolve, reject) => {
        if (typeof FileReader === "undefined") {
            reject(new Error("هذا المتصفح لا يدعم قراءة الصور."))
            return
        }

        const reader = new FileReader()
        reader.onerror = () => reject(reader.error || new Error("تعذر قراءة ملف الصورة."))
        reader.onload = () => {
            const image = new Image()
            image.onerror = () => reject(new Error("تعذر فتح ملف الصورة."))
            image.onload = () => {
                const maxSize = 512
                const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight))
                const canvas = document.createElement("canvas")
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
                const context = canvas.getContext("2d")
                if (!context) {
                    reject(new Error("تعذر تجهيز محرر الصورة."))
                    return
                }
                context.fillStyle = "#ffffff"
                context.fillRect(0, 0, canvas.width, canvas.height)
                context.drawImage(image, 0, 0, canvas.width, canvas.height)
                try {
                    resolve(canvas.toDataURL("image/jpeg", 0.82))
                } catch (error) {
                    reject(error)
                }
            }
            image.src = String(reader.result)
        }
        reader.readAsDataURL(file)
    })
}

function isSameAccount(first, second) {
    if (typeof first.email === "string" && typeof second.email === "string") {
        return first.email.toLowerCase() === second.email.toLowerCase()
    }
    return first.name === second.name
}

function restoreStorageValue(key, value) {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
}
