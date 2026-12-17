const userIconBox = document.getElementById("userIc")
const main = document.getElementById("main")
const accountPrompt = document.getElementById("accountPrompt")
const numberFormat = new Intl.NumberFormat("ar-EG")
const defaultTasks = [
    { id: "morning-dhikr", text: "أذكار الصباح", completedOn: "" },
    { id: "quran-reading", text: "قراءة صفحة من القرآن", completedOn: "" },
    { id: "evening-dhikr", text: "أذكار المساء", completedOn: "" }
]
const prayerNames = [
    { id: "Fajr", name: "الفجر" },
    { id: "Dhuhr", name: "الظهر" },
    { id: "Asr", name: "العصر" },
    { id: "Maghrib", name: "المغرب" },
    { id: "Isha", name: "العشاء" }
]
const prayerCities = ["Cairo", "Alexandria", "Giza", "Mansoura", "Tanta", "Port Said", "Ismailia", "Aswan"]
const dailyChallenges = [
    { type: "dhikr", title: "سبّح الله ٣٣ مرة", description: "خد دقيقة هدوء وردّد: سبحان الله.", activity: "dhikr", amount: 1 },
    { type: "dhikr", title: "صلّي على النبي ﷺ", description: "قول: اللهم صلّ وسلم على نبينا محمد.", activity: "dhikr", amount: 1 },
    { type: "quran", title: "اقرأ صفحة من القرآن", description: "صفحة واحدة اليوم خطوة جميلة.", activity: "pages", amount: 1 },
    { type: "quran", title: "اقرأ ٥ صفحات", description: "قسّمهم على اليوم لو ده أسهل ليك.", activity: "pages", amount: 5 },
    { type: "prayer", prayer: "Fajr", title: "حافظ على صلاة الفجر", description: "ابدأ يومك بالصلاة والذكر." },
    { type: "prayer", prayer: "Dhuhr", title: "صلّي الظهر في وقته", description: "خد استراحة قصيرة وصلّي الظهر." },
    { type: "prayer", prayer: "Asr", title: "ما تفوّتش صلاة العصر", description: "خلّي الصلاة محطة هدوء وسط يومك." },
    { type: "prayer", prayer: "Maghrib", title: "صلّي المغرب في وقته", description: "اختم نهارك بالصلاة والامتنان." },
    { type: "prayer", prayer: "Isha", title: "اختم يومك بصلاة العشاء", description: "صلّي العشاء وخد لحظة هدوء قبل النوم." }
]
const challengeLabels = { dhikr: "تحدّي ذكر", prayer: "تحدّي صلاة", quran: "تحدّي قرآن" }
const challengeIcons = {
    dhikr: "fa-solid fa-hands-praying",
    prayer: "fa-solid fa-mosque",
    quran: "fa-solid fa-book-open"
}

let userInfo = null
let dashboardDataLoadFailed = false
try {
    userInfo = JSON.parse(localStorage.getItem("currentUser") || "null")
} catch (error) {
    console.error("مش قادرين نقرأ بيانات الحساب المحفوظة.", error)
}

if (!userInfo || typeof userInfo !== "object" || typeof userInfo.name !== "string") {
    main.hidden = true
    accountPrompt.hidden = false
    document.getElementById("returnAcc").addEventListener("click", () => {
        window.location.href = "create.html"
    })
} else {
    initializeDashboard(userInfo)
}

function initializeDashboard(user) {
    const userButton = document.createElement("a")
    userButton.className = "user-profile-link"
    userButton.href = "account.html"
    userButton.setAttribute("aria-label", `إعدادات حساب ${user.name}`)
    userButton.title = user.name
    if (typeof user.avatar === "string" && user.avatar.startsWith("data:image/")) {
        const avatar = document.createElement("img")
        avatar.src = user.avatar
        avatar.alt = ""
        userButton.append(avatar)
    } else {
        const initial = document.createElement("span")
        initial.className = "profile-initial"
        initial.textContent = user.name.trim().charAt(0).toUpperCase()
        userButton.append(initial)
    }

    const profilePopover = document.createElement("div")
    profilePopover.className = "user-popover"
    profilePopover.setAttribute("aria-label", "ملخص حسابك")
    profilePopover.setAttribute("aria-hidden", "true")
    const popoverHeader = document.createElement("div")
    popoverHeader.className = "popover-header"
    const popoverName = document.createElement("strong")
    popoverName.textContent = user.name
    const popoverEmail = document.createElement("span")
    popoverEmail.textContent = user.email || "مفيش إيميل مسجل"
    popoverHeader.append(popoverName, popoverEmail)
    const popoverPages = document.createElement("div")
    popoverPages.className = "popover-pages"
    const popoverPageIcon = document.createElement("span")
    popoverPageIcon.className = "popover-page-icon"
    const bookIcon = document.createElement("i")
    bookIcon.className = "fa-solid fa-book-open"
    bookIcon.setAttribute("aria-hidden", "true")
    popoverPageIcon.append(bookIcon)
    const popoverPagesCopy = document.createElement("span")
    popoverPagesCopy.className = "popover-pages-copy"
    const popoverPagesLabel = document.createElement("span")
    popoverPagesLabel.textContent = "صفحات القرآن اليوم"
    const popoverPagesCount = document.createElement("strong")
    popoverPagesCount.id = "popoverQuranCount"
    popoverPagesCount.textContent = "٠"
    popoverPagesCopy.append(popoverPagesLabel, popoverPagesCount)
    popoverPages.append(popoverPageIcon, popoverPagesCopy)
    const popoverLink = document.createElement("a")
    popoverLink.className = "popover-account-link"
    popoverLink.href = "account.html"
    popoverLink.textContent = "إعدادات الحساب"
    profilePopover.append(popoverHeader, popoverPages, popoverLink)
    userIconBox.append(userButton, profilePopover)

    function positionPopover() {
        const buttonRect = userButton.getBoundingClientRect()
        const controlRect = userIconBox.getBoundingClientRect()
        const width = Math.min(290, window.innerWidth - 24)
        const left = Math.max(12, Math.min(
            buttonRect.left + buttonRect.width / 2 - width / 2,
            window.innerWidth - width - 12
        ))
        profilePopover.style.left = `${left - controlRect.left}px`
        profilePopover.style.top = `${buttonRect.bottom - controlRect.top + 10}px`
    }

    userIconBox.addEventListener("mouseenter", () => {
        profilePopover.setAttribute("aria-hidden", "false")
        positionPopover()
    })
    userIconBox.addEventListener("mouseleave", () => profilePopover.setAttribute("aria-hidden", "true"))
    userIconBox.addEventListener("focusin", () => {
        profilePopover.setAttribute("aria-hidden", "false")
        positionPopover()
    })
    userIconBox.addEventListener("focusout", event => {
        if (!userIconBox.contains(event.relatedTarget)) profilePopover.setAttribute("aria-hidden", "true")
    })
    window.addEventListener("resize", positionPopover)
    window.addEventListener("scroll", positionPopover, { passive: true })

    const welcomeTitle = document.getElementById("welcomeTitle")
    welcomeTitle.textContent = `أهلاً يا ${user.name}`

    const identity = typeof user.email === "string" && user.email
        ? user.email
        : user.name
    const storageKey = `adhkar-dashboard-v1:${identity}`
    const reminderToggle = document.getElementById("remindersEnabled")
    const morningReminderTime = document.getElementById("morningReminderTime")
    const eveningReminderTime = document.getElementById("eveningReminderTime")
    const reminderStatus = document.getElementById("reminderStatus")
    const firedReminders = new Set()
    let dashboardData = loadDashboardData(storageKey)
    if (!dashboardData) {
        dashboardData = { days: {}, tasks: defaultTasks.map(task => ({ ...task })) }
    }
    if (!dashboardData.days || typeof dashboardData.days !== "object" || Array.isArray(dashboardData.days)) {
        dashboardData.days = {}
    }
    if (!Array.isArray(dashboardData.tasks)) dashboardData.tasks = defaultTasks.map(task => ({ ...task }))
    let reminderStorageFailed = dashboardDataLoadFailed
    let reminderSettings = loadReminderSettings()

    const ensureDayStats = dateKey => {
        let stats = dashboardData.days[dateKey]
        if (!stats || typeof stats !== "object" || Array.isArray(stats)) {
            stats = { dhikr: 0, pages: 0, prayed: [], challengeDone: false }
            dashboardData.days[dateKey] = stats
        }
        if (!Number.isFinite(stats.dhikr) || stats.dhikr < 0) stats.dhikr = 0
        if (!Number.isFinite(stats.pages) || stats.pages < 0) stats.pages = 0
        if (!Array.isArray(stats.prayed)) stats.prayed = []
        else stats.prayed = stats.prayed.filter(prayer => prayerNames.some(item => item.id === prayer))
        if (typeof stats.challengeDone !== "boolean") stats.challengeDone = false
        return stats
    }
    const todayStats = () => ensureDayStats(getDateKey(new Date()))
    ensureDayStats(getDateKey(new Date()))
    const saveDashboardData = () => {
        if (dashboardDataLoadFailed) {
            document.getElementById("dashboardStorageStatus").textContent =
                "مش هنكتب فوق البيانات القديمة عشان ما نضيّعهاش؛ جرّب تفتح الصفحة من جديد بعد ما تصلّح التخزين."
            return false
        }
        const cutoff = new Date()
        cutoff.setDate(cutoff.getDate() - 30)
        const cutoffKey = getDateKey(cutoff)
        const days = Object.fromEntries(
            Object.entries(dashboardData.days).filter(([key]) => key >= cutoffKey)
        )
        try {
            localStorage.setItem(storageKey, JSON.stringify({ ...dashboardData, days }))
            dashboardData.days = days
            document.getElementById("dashboardStorageStatus").textContent = ""
            window.adhkarCloud?.onLocalDashboardSaved({ ...dashboardData, days })
            return true
        } catch (error) {
            console.error("مش قادرين نحفظ تقدمك على الجهاز.", error)
            document.getElementById("dashboardStorageStatus").textContent =
                "التغيير ظاهر دلوقتي، بس ما قدرناش نحفظه على الجهاز. فضّي مساحة وجرب تاني."
            return false
        }
    }

    let lastDashboardDate = getDateKey(new Date())
    const updateClock = () => {
        const now = new Date()
        const timeParts = new Intl.DateTimeFormat("en-US", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        }).formatToParts(now)
        const hour = timeParts.find(part => part.type === "hour").value
        const minute = timeParts.find(part => part.type === "minute").value
        const period = timeParts.find(part => part.type === "dayPeriod").value
        const timeValue = `${hour}:${minute}`
        const clockDisplay = document.getElementById("currentTime")
        const previousTime = clockDisplay.dataset.time || ""
        clockDisplay.replaceChildren()
        clockDisplay.setAttribute("aria-label", `${timeValue} ${period}`)
        for (const [index, character] of [...timeValue].entries()) {
            if (character === ":") {
                const separator = document.createElement("span")
                separator.className = "clock-separator"
                separator.textContent = character
                separator.setAttribute("aria-hidden", "true")
                clockDisplay.append(separator)
                continue
            }
            const digit = document.createElement("span")
            digit.className = "clock-digit"
            digit.setAttribute("aria-hidden", "true")
            const digitValue = document.createElement("span")
            digitValue.textContent = character
            digit.append(digitValue)
            if (previousTime && previousTime[index] !== character) digit.classList.add("is-changing")
            clockDisplay.append(digit)
        }
        const periodDisplay = document.createElement("span")
        periodDisplay.className = "clock-period"
        periodDisplay.textContent = period
        periodDisplay.setAttribute("aria-hidden", "true")
        if (previousTime && clockDisplay.dataset.period !== period) periodDisplay.classList.add("is-changing")
        clockDisplay.append(periodDisplay)
        clockDisplay.dataset.time = timeValue
        clockDisplay.dataset.period = period
        const clockCard = clockDisplay.closest(".clock-card")
        clockCard.classList.remove("is-ticking")
        window.requestAnimationFrame(() => {
            clockCard.classList.add("is-ticking")
            window.setTimeout(() => clockCard.classList.remove("is-ticking"), 700)
        })
        document.getElementById("currentDate").textContent = new Intl.DateTimeFormat("ar-EG", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        }).format(now)
        const dateKey = getDateKey(now)
        if (dateKey !== lastDashboardDate) {
            lastDashboardDate = dateKey
            ensureDayStats(dateKey)
            loadPrayerTimes()
            renderDashboard()
            saveDashboardData()
        }
    }

    function renderDashboard() {
        const stats = todayStats()
        document.getElementById("dhikrCount").textContent = numberFormat.format(stats.dhikr)
        document.getElementById("quranCount").textContent = numberFormat.format(stats.pages)
        document.getElementById("popoverQuranCount").textContent = numberFormat.format(stats.pages)
        document.getElementById("dhikrProgress").style.width = `${Math.min(stats.dhikr / 33 * 100, 100)}%`
        document.getElementById("quranProgress").style.width = `${Math.min(stats.pages / 5 * 100, 100)}%`
        renderChart()
        renderTasks()
        renderPrayerList()
        renderDailyChallenge()
    }

    function renderChart() {
        const chart = document.getElementById("activityChart")
        chart.replaceChildren()
        const days = []
        for (let offset = 6; offset >= 0; offset -= 1) {
            const date = new Date()
            date.setDate(date.getDate() - offset)
            const key = getDateKey(date)
            const stats = dashboardData.days[key]
                ? ensureDayStats(key)
                : { dhikr: 0, pages: 0, prayed: [] }
            days.push({
                date,
                value: stats.dhikr + stats.pages * 5 + stats.prayed.length * 4,
                key
            })
        }
        const maxValue = Math.max(10, ...days.map(day => day.value))
        days.forEach(day => {
            const column = document.createElement("div")
            column.className = "chart-day"
            const bar = document.createElement("span")
            bar.className = "chart-bar"
            bar.style.height = `${Math.max(5, day.value / maxValue * 100)}%`
            bar.title = `${new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(day.date)}: ${numberFormat.format(day.value)}`
            const label = document.createElement("span")
            label.textContent = new Intl.DateTimeFormat("ar-EG", { weekday: "short" }).format(day.date)
            column.append(bar, label)
            chart.append(column)
        })
    }

    function renderTasks() {
        const taskList = document.getElementById("taskList")
        const dateKey = getDateKey(new Date())
        const completed = dashboardData.tasks.filter(task => task.completedOn === dateKey).length
        document.getElementById("taskSummary").textContent =
            `${numberFormat.format(completed)} / ${numberFormat.format(dashboardData.tasks.length)}`
        taskList.replaceChildren()
        if (dashboardData.tasks.length === 0) {
            const emptyMessage = document.createElement("li")
            emptyMessage.className = "empty-tasks"
            emptyMessage.textContent = "القائمة فارغة. أضف أول مهمة بسيطة."
            taskList.append(emptyMessage)
            return
        }
        dashboardData.tasks.forEach(task => {
            const item = document.createElement("li")
            item.className = `task-item${task.completedOn === dateKey ? " is-complete" : ""}`
            const checkbox = document.createElement("input")
            checkbox.className = "task-check"
            checkbox.type = "checkbox"
            checkbox.checked = task.completedOn === dateKey
            checkbox.setAttribute("aria-label", `علّم إنك خلصت: ${task.text}`)
            checkbox.dataset.taskId = task.id
            const text = document.createElement("span")
            text.className = "task-text"
            text.textContent = task.text
            const removeButton = document.createElement("button")
            removeButton.className = "delete-task"
            removeButton.type = "button"
            removeButton.dataset.deleteTask = task.id
            removeButton.setAttribute("aria-label", `امسح المهمة: ${task.text}`)
            removeButton.innerHTML = '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>'
            item.append(checkbox, text, removeButton)
            taskList.append(item)
        })
    }

    let prayerTimes = {}
    let prayerRequestId = 0
    const prayerStatus = document.getElementById("prayerStatus")
    const prayerList = document.getElementById("prayerList")
    const prayerCitySelect = document.getElementById("prayerCity")
    const locationButton = document.getElementById("useCurrentLocation")
    const retryPrayerButton = document.getElementById("retryPrayerTimes")
    const prayerLocationKey = `${storageKey}:prayer-location`
    let prayerLocation = loadPrayerLocation()
    prayerCitySelect.value = prayerLocation.type === "city" ? prayerLocation.city : "custom"

    function loadPrayerLocation() {
        try {
            const saved = localStorage.getItem(prayerLocationKey)
            if (!saved) return { type: "city", city: "Cairo" }
            const parsed = JSON.parse(saved)
            if (
                parsed?.type === "city" &&
                prayerCities.includes(parsed.city)
            ) {
                return parsed
            }
            if (
                parsed?.type === "coordinates" &&
                Number.isFinite(parsed.latitude) && parsed.latitude >= -90 && parsed.latitude <= 90 &&
                Number.isFinite(parsed.longitude) && parsed.longitude >= -180 && parsed.longitude <= 180
            ) {
                return parsed
            }
            throw new Error("إعداد المدينة المحفوظ غير صالح.")
        } catch (error) {
            console.error("مش قادرين نقرأ إعداد مدينة الصلاة.", error)
            prayerStatus.textContent = "مش قادرين نقرأ المدينة المحفوظة؛ هنستخدم القاهرة مؤقتًا."
            return { type: "city", city: "Cairo" }
        }
    }

    function savePrayerLocation(location) {
        try {
            localStorage.setItem(prayerLocationKey, JSON.stringify(location))
            return true
        } catch (error) {
            console.error("مش قادرين نحفظ إعداد مدينة الصلاة.", error)
            return false
        }
    }

    function renderPrayerList() {
        const stats = todayStats()
        prayerList.replaceChildren()
        prayerNames.forEach(prayer => {
            const item = document.createElement("li")
            item.className = "prayer-item"
            const name = document.createElement("span")
            name.className = "prayer-name"
            name.textContent = prayer.name
            const time = document.createElement("time")
            time.className = "prayer-time"
            time.textContent = prayerTimes[prayer.id] || "--:--"
            const completed = stats.prayed.includes(prayer.id)
            const button = document.createElement("button")
            button.className = "prayer-check"
            button.type = "button"
            button.dataset.prayerId = prayer.id
            button.setAttribute("aria-pressed", String(completed))
            button.setAttribute("aria-label", `${completed ? "إلغاء تسجيل" : "علّم إنك صليت"} ${prayer.name}`)
            button.textContent = completed ? "تمت" : "صليتها"
            item.append(name, time, button)
            prayerList.append(item)
        })
    }

    async function loadPrayerTimes(locationSaved = true) {
        const requestId = ++prayerRequestId
        const controller = new AbortController()
        let timedOut = false
        const timeout = window.setTimeout(() => {
            timedOut = true
            controller.abort()
        }, 12000)
        const dateParts = getDateKey(new Date()).split("-")
        const apiDate = `${dateParts[2]}-${dateParts[1]}-${dateParts[0]}`
        const url = prayerLocation.type === "coordinates"
            ? new URL(`https://api.aladhan.com/v1/timings/${apiDate}`)
            : new URL(`https://api.aladhan.com/v1/timingsByCity/${apiDate}`)

        if (prayerLocation.type === "coordinates") {
            url.searchParams.set("latitude", String(prayerLocation.latitude))
            url.searchParams.set("longitude", String(prayerLocation.longitude))
        } else {
            url.searchParams.set("city", prayerLocation.city)
            url.searchParams.set("country", "Egypt")
        }
        url.searchParams.set("method", "5")

        prayerStatus.textContent = "جارٍ تحميل مواقيت الصلاة..."
        retryPrayerButton.hidden = true
        prayerTimes = {}
        renderPrayerList()
        document.getElementById("prayerCity").setAttribute("aria-busy", "true")
        try {
            const response = await fetch(url, { signal: controller.signal })
            if (!response.ok) throw new Error(`تعذر تحميل مواقيت الصلاة (HTTP ${response.status}).`)
            const payload = await response.json()
            const timings = payload?.data?.timings
            if (payload?.code !== 200 || !timings) throw new Error("مصدر المواقيت رجّع بيانات غير صالحة.")

            const formattedTimes = {}
            prayerNames.forEach(prayer => {
                const time = typeof timings[prayer.id] === "string" ? timings[prayer.id].split(" ")[0] : ""
                if (!/^\d{1,2}:\d{2}$/.test(time)) {
                    throw new Error(`ميعاد ${prayer.name} غير صالح.`)
                }
                formattedTimes[prayer.id] = time
            })
            if (requestId !== prayerRequestId) return
            prayerTimes = formattedTimes
            renderPrayerList()
            const selectedLocation = prayerLocation.type === "city"
                ? `مدينة ${prayerCitySelect.options[prayerCitySelect.selectedIndex].text}`
                : "موقعك الحالي"
            prayerStatus.textContent = `مواعيد ${selectedLocation} اليوم · طريقة الحساب المصرية.${locationSaved ? "" : " تعذّر حفظ اختيارك على الجهاز."}`
        } catch (error) {
            if (requestId !== prayerRequestId) return
            console.error("مش قادرين نحمّل مواقيت الصلاة.", error)
            prayerStatus.textContent = timedOut
                ? "استغرق تحميل المواقيت وقتًا طويلًا. تحقّق من اتصال الإنترنت وحاول مجددًا."
                : "تعذّر تحميل المواقيت. تحقّق من اتصال الإنترنت وحاول مجددًا."
            retryPrayerButton.hidden = false
        } finally {
            window.clearTimeout(timeout)
            if (requestId === prayerRequestId) {
                document.getElementById("prayerCity").setAttribute("aria-busy", "false")
            }
        }
    }

    function markPrayer(prayerId, completed) {
        const prayer = prayerNames.find(item => item.id === prayerId)
        if (!prayer) return
        const stats = todayStats()
        const prayed = new Set(stats.prayed)
        if (completed) prayed.add(prayerId)
        else prayed.delete(prayerId)
        stats.prayed = [...prayed]
        const challenge = getDailyChallenge()
        if (challenge.type === "prayer" && challenge.prayer === prayerId) {
            stats.challengeDone = completed
        }
        saveDashboardData()
        renderDashboard()
    }

    function getDailyChallenge() {
        const seed = `${identity}:${getDateKey(new Date())}`
        let hash = 0
        for (const character of seed) {
            hash = (hash * 31 + character.charCodeAt(0)) >>> 0
        }
        return dailyChallenges[hash % dailyChallenges.length]
    }

    function renderDailyChallenge() {
        const challenge = getDailyChallenge()
        const stats = todayStats()
        const completed = stats.challengeDone ||
            (challenge.type === "prayer" && stats.prayed.includes(challenge.prayer))
        const icon = document.createElement("i")
        icon.className = challengeIcons[challenge.type]
        icon.setAttribute("aria-hidden", "true")
        const challengeIcon = document.getElementById("challengeIcon")
        challengeIcon.replaceChildren(icon)
        document.getElementById("challengeCategory").textContent = challengeLabels[challenge.type]
        document.getElementById("challengeName").textContent = challenge.title
        document.getElementById("challengeDescription").textContent = challenge.description
        const button = document.getElementById("completeChallenge")
        button.disabled = completed
        button.textContent = completed
            ? "أُنجز تحدّي اليوم"
            : challenge.type === "prayer"
                ? `علّم إنك صليت ${prayerNames.find(item => item.id === challenge.prayer).name}`
                : "أنجزت التحدي"
        document.getElementById("challengeStatus").textContent = completed
            ? "أحسنت! تحدٍّ جديد غدًا."
            : "يتجدّد التحدّي يوميًا؛ اختر خطوة تناسبك."
    }

    function completeDailyChallenge() {
        const challenge = getDailyChallenge()
        if (challenge.type === "prayer") {
            markPrayer(challenge.prayer, true)
            return
        }
        const stats = todayStats()
        if (stats.challengeDone) return
        stats.challengeDone = true
        stats[challenge.activity] += challenge.amount
        saveDashboardData()
        renderDashboard()
    }

    prayerCitySelect.addEventListener("change", () => {
        if (!prayerCities.includes(prayerCitySelect.value)) return
        prayerLocation = { type: "city", city: prayerCitySelect.value }
        loadPrayerTimes(savePrayerLocation(prayerLocation))
    })
    locationButton.addEventListener("click", () => {
        if (!navigator.geolocation) {
            prayerStatus.textContent = "المتصفح لا يدعم تحديد الموقع. اختر مدينتك من القائمة."
            return
        }
        locationButton.disabled = true
        prayerStatus.textContent = "بانتظار إذنك لتحديد الموقع..."
        navigator.geolocation.getCurrentPosition(position => {
            locationButton.disabled = false
            const { latitude, longitude } = position.coords
            if (
                !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
                !Number.isFinite(longitude) || longitude < -180 || longitude > 180
            ) {
                prayerStatus.textContent = "الموقع الذي حدّده المتصفح غير صالح. اختر مدينتك من القائمة."
                return
            }
            prayerLocation = { type: "coordinates", latitude, longitude }
            prayerCitySelect.value = "custom"
            loadPrayerTimes(savePrayerLocation(prayerLocation))
        }, error => {
            locationButton.disabled = false
            prayerStatus.textContent = error.code === error.PERMISSION_DENIED
                ? "تم رفض إذن الموقع. اختر مدينتك من القائمة أو اسمح بالوصول من إعدادات المتصفح."
                : "تعذّر تحديد موقعك. اختر مدينتك من القائمة."
        }, { enableHighAccuracy: false, maximumAge: 600000, timeout: 10000 })
    })
    retryPrayerButton.addEventListener("click", () => loadPrayerTimes())
    prayerList.addEventListener("click", event => {
        const button = event.target.closest("[data-prayer-id]")
        if (!button) return
        markPrayer(button.dataset.prayerId, button.getAttribute("aria-pressed") !== "true")
    })
    document.getElementById("completeChallenge").addEventListener("click", completeDailyChallenge)

    function addActivity(type, amount = 1) {
        const dateKey = getDateKey(new Date())
        const stats = ensureDayStats(dateKey)
        stats[type] += amount
        saveDashboardData()
        renderDashboard()
    }

    function loadReminderSettings() {
        try {
            const parsed = dashboardData.reminders
            if (parsed === undefined) return { enabled: false, morningTime: "05:00", eveningTime: "21:00" }
            if (
                !parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
                typeof parsed.enabled !== "boolean" ||
                !isValidReminderTime(parsed.morningTime) ||
                !isValidReminderTime(parsed.eveningTime)
            ) {
                throw new Error("إعدادات التذكير المحفوظة مش بصيغة صالحة.")
            }
            return {
                enabled: parsed.enabled,
                morningTime: parsed.morningTime,
                eveningTime: parsed.eveningTime
            }
        } catch (error) {
            reminderStorageFailed = true
            console.error("مش قادرين نقرأ إعدادات التذكير.", error)
            reminderStatus.textContent = "مش قادرين نقرأ إعدادات التذكير؛ ما غيّرناش بياناتك."
            reminderStatus.classList.add("is-error")
            return { enabled: false, morningTime: "05:00", eveningTime: "21:00" }
        }
    }

    function isValidReminderTime(value) {
        return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
    }

    function renderReminderSettings() {
        reminderToggle.checked = reminderSettings.enabled
        morningReminderTime.value = reminderSettings.morningTime
        eveningReminderTime.value = reminderSettings.eveningTime
        morningReminderTime.disabled = !reminderSettings.enabled
        eveningReminderTime.disabled = !reminderSettings.enabled
        if (reminderStorageFailed) {
            reminderToggle.disabled = true
            morningReminderTime.disabled = true
            eveningReminderTime.disabled = true
        }
    }

    function saveReminderSettings() {
        if (reminderStorageFailed) return false
        const previousSettings = dashboardData.reminders
        dashboardData.reminders = { ...reminderSettings }
        if (!saveDashboardData()) {
            if (previousSettings === undefined) delete dashboardData.reminders
            else dashboardData.reminders = previousSettings
            reminderStatus.textContent = "مش قادرين نحفظ التغييرات. إعداداتك القديمة لسه محفوظة."
            reminderStatus.classList.add("is-error")
            return false
        }
        void window.adhkarCloud?.updateReminderPreferences(reminderSettings)
        return true
    }

    function updateReminderStatus(message, isError = false) {
        reminderStatus.textContent = message
        reminderStatus.classList.toggle("is-error", isError)
    }

    async function enableReminders() {
        if (!("Notification" in window) || !window.isSecureContext) {
            reminderSettings.enabled = false
            renderReminderSettings()
            updateReminderStatus("المتصفح أو الاتصال الحالي مش بيدعم الإشعارات. استخدم رابط HTTPS ومتصفحًا أحدث.", true)
            return
        }

        reminderToggle.disabled = true
        let permission = Notification.permission
        try {
            if (permission === "default") permission = await Notification.requestPermission()
        } catch (error) {
            console.error("مش قادرين نطلب إذن الإشعارات.", error)
            reminderSettings.enabled = false
            renderReminderSettings()
            updateReminderStatus("ما قدرناش نطلب إذن الإشعارات. راجع إعدادات المتصفح.", true)
            return
        } finally {
            reminderToggle.disabled = reminderStorageFailed
        }

        if (permission !== "granted") {
            reminderSettings.enabled = false
            renderReminderSettings()
            updateReminderStatus(
                permission === "denied"
                    ? "الإشعارات مرفوضة من المتصفح. فعّلها من إعدادات الموقع لو حبيت."
                    : "ما اتفعّلتش الإشعارات. تقدر تجرّب تاني من هنا.",
                true
            )
            return
        }

        reminderSettings.enabled = true
        renderReminderSettings()
        if (!saveReminderSettings()) {
            reminderSettings.enabled = false
            renderReminderSettings()
            return
        }
        updateReminderStatus(
            `التذكيران اتفعّلوا يوميًا الساعة ${reminderSettings.morningTime} و${reminderSettings.eveningTime} حسب توقيت جهازك.`
        )
    }

    async function deliverReminder(kind, now, dateKey) {
        const firedKey = `${dateKey}:${kind}`
        if (firedReminders.has(firedKey)) return
        firedReminders.add(firedKey)
        const morning = kind === "morning"
        const options = {
            body: morning ? "خد دقيقة هدوء وابدأ يومك بالذكر." : "اختم يومك بذكر بسيط يطمّن قلبك.",
            icon: new URL("../assets/icon-192.png", window.location.href).href,
            tag: `adhkar-${kind}-${dateKey}`,
            data: { url: new URL("user.html", window.location.href).href }
        }
        try {
            const registration = "serviceWorker" in navigator
                ? await navigator.serviceWorker.getRegistration()
                : null
            if (registration?.showNotification) {
                await registration.showNotification(
                    morning ? "وقت أذكار الصباح" : "وقت أذكار المساء",
                    options
                )
            } else {
                new Notification(morning ? "وقت أذكار الصباح" : "وقت أذكار المساء", options)
            }
            const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
            updateReminderStatus(`ظهر تذكير ${morning ? "الصباح" : "المساء"} الساعة ${time}.`)
        } catch (error) {
            firedReminders.delete(firedKey)
            console.error("مش قادرين نظهر تذكير الذكر.", error)
            updateReminderStatus("ما قدرناش نظهر الإشعار. راجع إذن الإشعارات في إعدادات المتصفح.", true)
        }
    }

    function checkReminders() {
        if (
            !reminderSettings.enabled ||
            document.visibilityState !== "visible" ||
            !("Notification" in window) ||
            Notification.permission !== "granted"
        ) return

        const now = new Date()
        const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
        const dateKey = getDateKey(now)
        if (time === reminderSettings.morningTime) deliverReminder("morning", now, dateKey)
        if (time === reminderSettings.eveningTime) deliverReminder("evening", now, dateKey)
    }

    reminderToggle.addEventListener("change", () => {
        if (reminderToggle.checked) {
            void enableReminders()
            return
        }
        reminderSettings.enabled = false
        if (!saveReminderSettings()) {
            reminderSettings.enabled = true
            renderReminderSettings()
            return
        }
        renderReminderSettings()
        updateReminderStatus("التذكيرات متوقفة.")
    })

    function updateReminderTime(input, key) {
        if (!isValidReminderTime(input.value)) {
            updateReminderStatus("اختار وقتًا صالحًا للتذكير.", true)
            return
        }
        const previousSettings = { ...reminderSettings }
        reminderSettings = { ...reminderSettings, [key]: input.value }
        if (!saveReminderSettings()) {
            reminderSettings = previousSettings
            renderReminderSettings()
            return
        }
        updateReminderStatus(
            `مواعيد التذكير: ${reminderSettings.morningTime} و${reminderSettings.eveningTime} حسب توقيت جهازك.`
        )
    }

    morningReminderTime.addEventListener("change", () => updateReminderTime(morningReminderTime, "morningTime"))
    eveningReminderTime.addEventListener("change", () => updateReminderTime(eveningReminderTime, "eveningTime"))
    document.addEventListener("visibilitychange", checkReminders)
    renderReminderSettings()
    if (!("Notification" in window)) {
        reminderToggle.disabled = true
        updateReminderStatus("المتصفح الحالي لا يدعم إشعارات الويب.", true)
    } else if (reminderSettings.enabled && Notification.permission !== "granted") {
        reminderSettings.enabled = false
        renderReminderSettings()
        updateReminderStatus("إذن الإشعارات مش مفعّل؛ فعّل التذكيرات تاني لو حبيت.")
    } else if (reminderSettings.enabled) {
        updateReminderStatus(
            `التذكيران مفعّلان الساعة ${reminderSettings.morningTime} و${reminderSettings.eveningTime}. لازم الصفحة تفضل مفتوحة.`
        )
    }
    window.setInterval(checkReminders, 15000)

    let adhkar = [
        {
            text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ",
            category: "ذكر وتسبيح"
        },
        {
            text: "لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ",
            category: "دعاء"
        },
        {
            text: "اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
            category: "الصلاة على النبي ﷺ"
        }
    ]
    let currentDhikrIndex = -1

    function showNextDhikr() {
        if (adhkar.length > 1) {
            let nextIndex = Math.floor(Math.random() * adhkar.length)
            if (nextIndex === currentDhikrIndex) nextIndex = (nextIndex + 1) % adhkar.length
            currentDhikrIndex = nextIndex
        } else {
            currentDhikrIndex = 0
        }
        const dhikr = adhkar[currentDhikrIndex]
        document.getElementById("dhikrText").textContent = dhikr.text
        document.getElementById("dhikrCategory").textContent = dhikr.category
        const quoteContent = document.querySelector(".quote-content")
        quoteContent.classList.remove("is-changing")
        window.requestAnimationFrame(() => quoteContent.classList.add("is-changing"))
    }

    async function loadAdhkar() {
        const controller = new AbortController()
        const timeout = window.setTimeout(() => controller.abort(), 12000)
        try {
            const response = await fetch(
                "https://raw.githubusercontent.com/rn0x/Adhkar-json/main/adhkar.json",
                { signal: controller.signal }
            )
            if (!response.ok) throw new Error(`مش قادرين نحمّل الأذكار (HTTP ${response.status}).`)
            const payload = await response.json()
            const fetchedAdhkar = payload.flatMap(category =>
                (Array.isArray(category.array) ? category.array : [])
                    .filter(item => typeof item.text === "string" && item.text.trim())
                    .map(item => ({ text: item.text, category: category.category || "أذكار" }))
            )
            if (fetchedAdhkar.length === 0) throw new Error("لم يُرجع مصدر الأذكار أي أذكار صالحة.")
            adhkar = fetchedAdhkar
            document.getElementById("dhikrSource").textContent = "من حصن المسلم · يتجدّد كل دقيقة"
            showNextDhikr()
        } catch (error) {
            console.error("مش قادرين نجيب الأذكار من المصدر.", error)
            document.getElementById("dhikrSource").textContent = "أذكار محفوظة · تتجدّد كل دقيقة"
            showNextDhikr()
        } finally {
            window.clearTimeout(timeout)
        }
    }

    document.getElementById("dhikrDone").addEventListener("click", () => addActivity("dhikr"))
    document.getElementById("quranPageBtn").addEventListener("click", () => addActivity("pages"))
    document.getElementById("nextDhikr").addEventListener("click", showNextDhikr)
    document.getElementById("taskForm").addEventListener("submit", event => {
        event.preventDefault()
        const input = document.getElementById("taskInput")
        const text = input.value.trim()
        if (!text) {
            input.focus()
            return
        }
        dashboardData.tasks.push({
            id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            text,
            completedOn: ""
        })
        saveDashboardData()
        renderTasks()
        input.value = ""
        input.focus()
    })
    document.getElementById("taskList").addEventListener("change", event => {
        if (!(event.target instanceof HTMLInputElement) || !event.target.matches(".task-check")) return
        const task = dashboardData.tasks.find(item => item.id === event.target.dataset.taskId)
        if (!task) return
        task.completedOn = event.target.checked ? getDateKey(new Date()) : ""
        saveDashboardData()
        renderTasks()
    })
    document.getElementById("taskList").addEventListener("click", event => {
        const removeButton = event.target.closest("[data-delete-task]")
        if (!removeButton) return
        dashboardData.tasks = dashboardData.tasks.filter(task => task.id !== removeButton.dataset.deleteTask)
        saveDashboardData()
        renderTasks()
    })

    renderDashboard()
    updateClock()
    loadPrayerTimes()
    showNextDhikr()
    loadAdhkar()
    window.setInterval(showNextDhikr, 60 * 1000)
    const millisecondsToNextMinute = (60 - new Date().getSeconds()) * 1000
    window.setTimeout(() => {
        updateClock()
        window.setInterval(updateClock, 60 * 1000)
    }, millisecondsToNextMinute)
}

function loadDashboardData(storageKey) {
    try {
        const savedData = localStorage.getItem(storageKey)
        if (!savedData) return null
        const parsedData = JSON.parse(savedData)
        if (
            !parsedData || typeof parsedData !== "object" || Array.isArray(parsedData) ||
            !parsedData.days || typeof parsedData.days !== "object" || Array.isArray(parsedData.days) ||
            !Array.isArray(parsedData.tasks) ||
            parsedData.tasks.some(task =>
                !task || typeof task.id !== "string" ||
                typeof task.text !== "string" || task.text.length > 80 ||
                typeof task.completedOn !== "string"
            )
        ) {
            throw new Error("بيانات التقدم المحفوظة مش بصيغة صالحة.")
        }
        return parsedData
    } catch (error) {
        dashboardDataLoadFailed = true
        console.error("مش قادرين نقرأ تقدمك المحفوظ.", error)
        const status = document.getElementById("dashboardStorageStatus")
        if (status) status.textContent = "مش قادرين نقرأ التقدم المحفوظ. بياناتك القديمة لسه على الجهاز."
        return null
    }
}

function getDateKey(date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const day = String(date.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
}
