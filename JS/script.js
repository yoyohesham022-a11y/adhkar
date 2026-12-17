const headEl = document.querySelector(".head");
function updateScrolledHead() {
    if (window.scrollY > 40) {
        headEl.classList.add("scrolled")
    }
    else{
        headEl.classList.remove("scrolled")
    }
}
window.addEventListener("scroll", updateScrolledHead)
updateScrolledHead()
const toggleBtnEl = document.getElementById("toggleBtn")
const themeIconEl = toggleBtnEl?.querySelector("i")
if (themeIconEl) themeIconEl.style.transition = "all 0.3s ease"

function setTheme(isDark) {
    document.body.classList.toggle("dark", isDark)

    if (themeIconEl) {
        themeIconEl.classList.toggle("fa-moon", !isDark)
        themeIconEl.style.transition = "all 0.3s ease"
        themeIconEl.classList.toggle("fa-sun", isDark)
        themeIconEl.style.transition = "all 0.3s ease"
    }

    if (toggleBtnEl) {
        toggleBtnEl.setAttribute("aria-label", isDark ? "شغّل الوضع النهاري" : "شغّل الوضع الليلي")
        toggleBtnEl.setAttribute("title", isDark ? "الوضع النهاري" : "الوضع الليلي")
    }
}

if (toggleBtnEl) {
    let savedTheme = null
    try {
        savedTheme = localStorage.getItem("theme")
    } catch (error) {
        console.error("مش قادرين نقرأ إعداد المظهر المحفوظ.", error)
    }
    setTheme(savedTheme === "dark")

    toggleBtnEl.addEventListener("click", () => {
        const isDark = !document.body.classList.contains("dark")
        setTheme(isDark)
        try {
            localStorage.setItem("theme", isDark ? "dark" : "light")
        } catch (error) {
            console.error("مش قادرين نحفظ إعداد المظهر.", error)
        }
    })
}
const scrollRevealCards = document.querySelectorAll(
    ".feature-card, .content-card, .ready"
)

if (
    scrollRevealCards.length &&
    "IntersectionObserver" in window &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = "1"
                entry.target.style.transform = "translateY(0)"
                observer.unobserve(entry.target)
            }
        })
    }, { threshold: 0.15 })

    scrollRevealCards.forEach(card => {
        card.style.transition = "none"
        card.style.opacity = "0"
        card.style.transform = "translateY(32px)"
        const resetRevealStyles = event => {
            if (event.target === card && event.propertyName === "opacity") {
                card.style.opacity = ""
                card.style.transform = ""
                card.style.transition = ""
                card.removeEventListener("transitionend", resetRevealStyles)
            }
        }
        card.addEventListener("transitionend", resetRevealStyles)
    })

    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            scrollRevealCards.forEach(card => {
                card.style.transition =
                    "opacity 900ms ease, transform 900ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 300ms ease-in-out"
                revealObserver.observe(card)
            })
        })
    })
}