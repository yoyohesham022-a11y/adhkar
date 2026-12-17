const accountControl = document.getElementById("homeAccountControl")
let currentUser = null
let storedAccounts = []

try {
    currentUser = JSON.parse(localStorage.getItem("currentUser") || "null")
} catch (error) {
    console.error("مش قادرين نقرأ الحساب الحالي.", error)
}

if (currentUser && (typeof currentUser !== "object" || typeof currentUser.name !== "string")) {
    currentUser = null
}

let savedAccounts = null
try {
    savedAccounts = localStorage.getItem("userArray")
} catch (error) {
    console.error("مش قادرين نوصل للحسابات المحفوظة.", error)
}
if (savedAccounts) {
    try {
        const parsedAccounts = JSON.parse(savedAccounts)
        if (!Array.isArray(parsedAccounts)) throw new Error("قائمة الحسابات المحفوظة ليست قائمة صالحة.")
        storedAccounts = parsedAccounts.filter(account =>
            account && typeof account === "object" && typeof account.name === "string"
        )
    } catch (error) {
        console.error("مش قادرين نقرأ الحسابات المحفوظة.", error)
    }
}

const seenAccountIds = new Set()
const accounts = storedAccounts.filter(account => {
    const identity = getAccountIdentity(account)
    if (seenAccountIds.has(identity)) return false
    seenAccountIds.add(identity)
    return true
})

if (currentUser) {
    const currentIndex = accounts.findIndex(account => isSameAccount(account, currentUser))
    if (currentIndex >= 0) accounts[currentIndex] = { ...accounts[currentIndex], ...currentUser }
    else accounts.unshift(currentUser)
}

if (accounts.length > 0) {
    renderHomeAccountPicker(accounts, currentUser)
}

function renderHomeAccountPicker(accounts, activeUser) {
    const createLink = document.getElementById("createAccBtn")
    if (createLink) createLink.remove()

    const accountButton = document.createElement("button")
    accountButton.className = "home-account-button"
    accountButton.type = "button"
    accountButton.setAttribute("aria-haspopup", "dialog")
    accountButton.setAttribute("aria-expanded", "false")
    const accountCountLabel = accounts.length === 1
        ? "حساب واحد"
        : accounts.length === 2
            ? "حسابين"
            : `${new Intl.NumberFormat("ar-EG").format(accounts.length)} حسابات`
    accountButton.setAttribute("aria-label", `اختر حسابًا من ${accountCountLabel}`)
    const avatarStack = document.createElement("span")
    avatarStack.className = `home-avatar-stack${accounts.length === 1 ? " is-single" : ""}`
    const activeAccount = activeUser && accounts.find(account => isSameAccount(account, activeUser))
    const avatarAccounts = activeAccount
        ? [activeAccount, ...accounts.filter(account => account !== activeAccount)]
        : accounts

    avatarAccounts.slice(0, 3).forEach((account, index) => {
        const avatar = createAccountAvatar(account, "home-avatar")
        avatar.style.setProperty("--avatar-index", String(index))
        avatarStack.append(avatar)
    })
    accountButton.append(avatarStack)

    if (accounts.length > 1) {
        const countBadge = document.createElement("span")
        countBadge.className = "home-account-count"
        countBadge.textContent = new Intl.NumberFormat("ar-EG").format(accounts.length)
        countBadge.setAttribute("aria-hidden", "true")
        accountButton.append(countBadge)
    }

    const popover = document.createElement("div")
    popover.className = "home-account-popover"
    popover.id = "homeAccountPopover"
    popover.setAttribute("role", "dialog")
    popover.setAttribute("aria-label", "اختر حسابًا")
    popover.setAttribute("aria-hidden", "true")

    const popoverHeading = document.createElement("div")
    popoverHeading.className = "home-popover-heading"
    const headingCopy = document.createElement("div")
    const headingEyebrow = document.createElement("span")
    headingEyebrow.className = "eyebrow"
    headingEyebrow.textContent = "حساباتك على الجهاز ده"
    const heading = document.createElement("h2")
    heading.textContent = "اختر الحساب الذي تريد المتابعة به"
    headingCopy.append(headingEyebrow, heading)
    const closeButton = document.createElement("button")
    closeButton.className = "home-popover-close"
    closeButton.type = "button"
    closeButton.setAttribute("aria-label", "أغلق قائمة الحسابات")
    closeButton.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>'
    popoverHeading.append(headingCopy, closeButton)

    const accountList = document.createElement("ul")
    accountList.className = "home-account-list"
    accountList.setAttribute("aria-label", "الحسابات المتاحة")
    accounts.forEach((account, index) => {
        const item = document.createElement("li")
        const option = document.createElement("button")
        option.className = "home-account-option"
        option.type = "button"
        option.dataset.accountIndex = String(index)
        option.setAttribute("aria-label", `كمّل باسم ${account.name}`)
        const isActive = activeUser && isSameAccount(account, activeUser)
        if (isActive) option.classList.add("is-active")

        const avatar = createAccountAvatar(account, "home-option-avatar")
        const copy = document.createElement("span")
        copy.className = "home-account-copy"
        const name = document.createElement("strong")
        name.textContent = account.name
        const email = document.createElement("small")
        email.textContent = account.email || "مفيش بريد إلكتروني مسجل"
        copy.append(name, email)
        option.append(avatar, copy)

        if (isActive) {
            const activeBadge = document.createElement("span")
            activeBadge.className = "home-active-badge"
            activeBadge.textContent = "الحساب الحالي"
            option.append(activeBadge)
        } else {
            const arrow = document.createElement("span")
            arrow.className = "home-account-arrow"
            arrow.innerHTML = '<i class="fa-solid fa-arrow-left" aria-hidden="true"></i>'
            option.append(arrow)
        }
        item.append(option)
        accountList.append(item)
    })

    const status = document.createElement("p")
    status.className = "home-account-status"
    status.setAttribute("role", "status")
    status.setAttribute("aria-live", "polite")
    popover.append(popoverHeading, accountList, status)
    accountControl.append(accountButton, popover)

    function setPopoverOpen(isOpen) {
        popover.classList.toggle("is-open", isOpen)
        popover.setAttribute("aria-hidden", String(!isOpen))
        accountButton.setAttribute("aria-expanded", String(isOpen))
        if (isOpen) positionPopover()
    }

    function positionPopover() {
        const buttonRect = accountButton.getBoundingClientRect()
        const controlRect = accountControl.getBoundingClientRect()
        const width = Math.min(320, window.innerWidth - 24)
        const viewportLeft = Math.max(12, Math.min(
            buttonRect.left + buttonRect.width / 2 - width / 2,
            window.innerWidth - width - 12
        ))
        popover.style.left = `${viewportLeft - controlRect.left}px`
        popover.style.top = `${buttonRect.bottom - controlRect.top + 10}px`
    }

    accountButton.addEventListener("click", () => {
        setPopoverOpen(popover.getAttribute("aria-hidden") === "true")
    })
    closeButton.addEventListener("click", () => {
        setPopoverOpen(false)
        accountButton.focus()
    })
    accountList.addEventListener("click", event => {
        const option = event.target.closest("[data-account-index]")
        if (!option) return
        const selectedAccount = accounts[Number(option.dataset.accountIndex)]
        if (!selectedAccount) return
        try {
            localStorage.setItem("currentUser", JSON.stringify(selectedAccount))
            localStorage.setItem("isCreated", "true")
            window.location.href = "user.html"
        } catch (error) {
            console.error("مش قادرين نفتح الحساب اللي اخترته.", error)
            status.textContent = "حصلت مشكلة وإحنا بنفتح الحساب. اتأكد إن فيه مساحة تخزين كفاية."
        }
    })

    document.addEventListener("click", event => {
        if (!accountControl.contains(event.target)) setPopoverOpen(false)
    })
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && popover.classList.contains("is-open")) {
            setPopoverOpen(false)
            accountButton.focus()
        }
    })
    window.addEventListener("resize", () => {
        if (popover.classList.contains("is-open")) positionPopover()
    })
    window.addEventListener("scroll", () => {
        if (popover.classList.contains("is-open")) positionPopover()
    }, { passive: true })
}

function createAccountAvatar(account, className) {
    const avatar = document.createElement("span")
    avatar.className = className
    const imageSource = typeof account.avatar === "string" && account.avatar.startsWith("data:image/")
        ? account.avatar
        : ""

    if (imageSource) {
        const image = document.createElement("img")
        image.src = imageSource
        image.alt = ""
        image.onerror = () => {
            const initial = document.createElement("span")
            initial.textContent = account.name.trim().charAt(0).toUpperCase()
            avatar.replaceChildren(initial)
        }
        avatar.append(image)
        return avatar
    }

    const initial = document.createElement("span")
    initial.textContent = account.name.trim().charAt(0).toUpperCase()
    avatar.append(initial)
    return avatar
}

function getAccountIdentity(account) {
    return typeof account.email === "string" && account.email
        ? account.email.toLowerCase()
        : account.name
}

function isSameAccount(first, second) {
    if (typeof first.email === "string" && typeof second.email === "string") {
        return first.email.toLowerCase() === second.email.toLowerCase()
    }
    return first.name === second.name
}
