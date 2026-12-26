#!/usr/bin/env python3
"""Build the GitHub Pages site (docs/) from the Markdown sources (content/).

Usage:  python3 tools/build.py

Each content/session-XX.md becomes docs/session-XX.html, built on
templates/codelab-template.html (skeleton, CSS and JavaScript are kept as is).
Requires pandoc (Markdown to HTML).
"""
import html
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
DOCS = ROOT / "docs"
TEMPLATE = (ROOT / "templates" / "codelab-template.html").read_text(encoding="utf-8")
INDEX_TEMPLATE = (ROOT / "templates" / "index-template.html").read_text(encoding="utf-8")

COURSE = "Systèmes d'exploitation mobiles"
CLASS = "IAM1"
TEACHER = "Prof. Wael Bouazizi"

SESSIONS = [
    {"id": "00", "file": "session-00.md", "label": "Préparation - avant le 08/01",
     "title": "Session 00 - Préparer son environnement", "mini": "Linux ou WSL2, QEMU, première compilation Buildroot (à la maison)"},
    {"id": "01", "file": "session-01.md", "label": "Séance 1 - 08/01",
     "title": "Session 01 - Architecture d'un OS mobile, premier système embarqué", "mini": "Buildroot + QEMU : votre propre Linux ARM 64 bits"},
    {"id": "02", "file": "session-02.md", "label": "Séance 2 - 15/01",
     "title": "Session 02 - Ordonnancement et noyau temps réel", "mini": "PREEMPT_RT, cyclictest, tâche périodique en C"},
    {"id": "03", "file": "session-03.md", "label": "Séance 3 - 22/01",
     "title": "Session 03 - Noyau sur mesure et gestion de la mémoire", "mini": "Noyau allégé, OOM killer, zRAM, LMKD sous Android"},
    {"id": "04", "file": "session-04.md", "label": "Séance 4 - 29/01",
     "title": "Session 04 - Entrées-sorties, pilotes et sécurité", "mini": "Pilote /dev/iam, droits Unix, SELinux sous Android"},
    {"id": "mp", "file": "mini-projet.md", "label": "Mini-projet - 21/01 et 05/02",
     "title": "Mini-projet - Concevoir un OS embarqué sur mesure", "mini": "Spécification le 21/01, soutenance le 05/02"},
]

# Self-check quizzes (3 options, exactly one correct, no grade).
QUIZZES = {
    "01": [
        ("Un fabricant change de capteur photo. Grâce à la HAL, quelle partie d'Android doit être modifiée ?",
         ["Le framework applicatif et toutes les applications photo", "Seulement l'implémentation de la HAL caméra et le pilote", "Le runtime ART"], "b",
         "La HAL fixe une interface stable entre le framework et le matériel : seul le code du fabricant situé sous cette interface change."),
        ("Vous lancez `file output/target/bin/busybox` sur votre PC x86_64. Que lisez-vous ?",
         ["ELF 64-bit, x86-64", "ELF 64-bit, ARM aarch64", "Un script shell"], "b",
         "La chaîne croisée de Buildroot produit du code pour la cible ARM : le PC le compile mais ne peut pas l'exécuter lui-même."),
        ("Un script nommé `bonjour` (sans S devant), exécutable, est placé dans /etc/init.d/. Que se passe-t-il au démarrage ?",
         ["Il est lancé en dernier", "Il n'est pas lancé", "Le démarrage échoue"], "b",
         "rcS ne lance que les scripts dont le nom commence par S suivi d'un numéro, dans l'ordre alphabétique."),
    ],
    "02": [
        ("Une tâche SCHED_FIFO de priorité 10 et une tâche SCHED_OTHER de nice -20 sont prêtes sur un seul cœur. Laquelle s'exécute ?",
         ["La tâche SCHED_OTHER, car nice -20 est le maximum", "La tâche SCHED_FIFO", "Elles alternent à parts égales"], "b",
         "Toute tâche temps réel passe avant toute tâche normale ; le nice ne départage que les tâches SCHED_OTHER entre elles."),
        ("Après l'activation de PREEMPT_RT, quelle mesure de cyclictest doit surtout s'améliorer sous charge ?",
         ["Min", "Avg", "Max"], "c",
         "PREEMPT_RT borne le pire cas. La moyenne reste semblable, parfois un peu moins bonne."),
        ("Trois tâches ont U = 0,75. Que garantit EDF ?",
         ["Rien, il faut U ≤ 0,69", "Toutes les échéances sont respectées", "Seulement la tâche la plus prioritaire"], "b",
         "Pour EDF, U ≤ 1 est une condition nécessaire et suffisante."),
    ],
    "03": [
        ("Un programme fait `malloc` de 100 Mo puis n'écrit que dans 10 Mo. Combien de RAM physique utilise-t-il environ ?",
         ["100 Mo", "10 Mo", "0 Mo"], "b",
         "La RAM n'est fournie qu'au premier accès à chaque page : seules les pages écrites occupent de la mémoire physique."),
        ("Deux processus consomment autant de mémoire, mais l'un a oom_score_adj = 1000. Lequel l'OOM killer tue-t-il ?",
         ["Celui à 1000", "Celui à 0", "Le plus ancien"], "a",
         "oom_score_adj s'ajoute au score : à 1000, le processus devient la victime prioritaire, comme une application en cache sous Android."),
        ("Que gagne-t-on avec zRAM si les données sont déjà compressées (photos JPEG) ?",
         ["Autant qu'avec du texte", "Presque rien", "Le double de mémoire"], "b",
         "Des données déjà compressées ne se compressent plus : zRAM consomme alors du processeur sans libérer de place."),
    ],
    "04": [
        ("Pourquoi un pilote utilise-t-il copy_from_user au lieu de lire directement le pointeur reçu de l'application ?",
         ["Parce que c'est plus rapide", "Parce que l'adresse peut être invalide ou viser la mémoire du noyau", "Parce que le noyau n'a pas de pointeurs"], "b",
         "L'adresse vient de l'espace utilisateur : copy_from_user la vérifie et gère proprement un défaut de page."),
        ("/dev/iam a les droits 644 et appartient à root. Que peut faire l'utilisateur etudiant ?",
         ["Lire et écrire", "Lire seulement", "Rien"], "b",
         "644 : lecture et écriture pour le propriétaire, lecture seule pour les autres."),
        ("Sur un téléphone du commerce, un service système compromis tourne en root. Qu'est-ce qui l'empêche encore d'ouvrir le pilote de la caméra ?",
         ["Les droits Unix", "SELinux, qui confine son domaine", "Rien"], "b",
         "Root contourne le DAC, pas la politique SELinux : seul le domaine de la HAL caméra a le droit d'ouvrir ce pilote."),
    ],
}

ICONS = {
    "objectifs": "fa-flag", "cours": "fa-book-open", "etape": "fa-terminal", "depannage": "fa-wrench",
    "livrable": "fa-box-archive", "defi": "fa-trophy", "quiz": "fa-circle-question", "info": "fa-circle-info",
}


def md_to_html(md: str) -> str:
    out = subprocess.run(["pandoc", "-f", "gfm", "-t", "html", "--no-highlight", "--wrap=none"],
                         input=md, capture_output=True, text=True, check=True).stdout
    return style_html(out)


def style_html(h: str) -> str:
    lang_map = {"bash": "bash", "sh": "bash", "c": "c", "powershell": "powershell", "": "none"}

    def code_block(m):
        lang = lang_map.get(m.group(1) or "", m.group(1) or "bash")
        body = m.group(2)
        if lang == "none":  # expected output or diagram: nothing to copy
            return f'<pre><code class="language-none">{body}</code></pre>'
        label = "Copier le code C" if lang == "c" else "Copier la commande"
        return (f'<div class="code-block-wrapper">\n  <button class="copy-btn" aria-label="{label}">Copier</button>\n'
                f'  <pre><code class="language-{lang}">{body}</code></pre>\n</div>')

    h = re.sub(r'<pre(?: class="([a-z]+)")?><code>(.*?)</code></pre>', code_block, h, flags=re.S)
    # Plain-text blocks (expected outputs, diagrams) keep a neutral language.
    h = h.replace('class="language-plaintext"', 'class="language-none"')
    h = re.sub(r"<table>", '<div class="overflow-x-auto my-4"><table class="w-full text-sm text-left border border-gray-200">', h)
    h = h.replace("</table>", "</table></div>")
    h = h.replace("<thead>", '<thead class="bg-gray-100 text-gray-700">').replace("<tbody>", '<tbody class="text-gray-700">')
    h = re.sub(r"<tr>", '<tr class="border-t border-gray-200">', h)
    h = re.sub(r"<th(?: style=\"[^\"]*\")?>", '<th scope="col" class="px-3 py-2">', h)
    h = re.sub(r"<td(?: style=\"[^\"]*\")?>", '<td class="px-3 py-2 align-top">', h)
    h = re.sub(r"<p>", '<p class="text-gray-700 leading-relaxed mb-3">', h)
    h = re.sub(r"<ul>", '<ul class="list-disc pl-6 space-y-1 text-gray-700 mb-3">', h)
    h = re.sub(r"<ol>", '<ol class="list-decimal pl-6 space-y-1 text-gray-700 mb-3">', h)
    h = re.sub(r"<h3[^>]*>", '<h4 class="font-medium text-gray-900 mt-4 mb-2">', h).replace("</h3>", "</h4>")
    h = re.sub(r"<code>", '<code class="bg-gray-100 px-1.5 py-0.5 rounded text-sm">', h)
    h = re.sub(r'<a href="(fichiers/[^"]+)">', r'<a class="text-brand underline" href="\1" download>', h)
    h = re.sub(r'<a href="(http[^"]+)">', r'<a class="text-brand underline" href="\1">', h)
    h = re.sub(r'<p class="formula">', '<p class="text-center text-lg font-medium text-gray-900 my-4">', h)
    h = re.sub(
        r"<blockquote>\s*(.*?)\s*</blockquote>",
        lambda m: ('<div class="border-l-4 border-blue-500 bg-blue-50 p-4 rounded flex gap-3 my-4">'
                   '<i class="fa-solid fa-circle-info text-blue-500 mt-1" aria-hidden="true"></i>'
                   f'<div class="text-sm text-gray-800">{m.group(1)}</div></div>'),
        h, flags=re.S)
    return h


def card(title: str, icon: str, body_html: str, first: bool) -> str:
    size = "text-xl" if first else "text-lg"
    mt = "" if first else " mt-6"
    return (f'<div class="md-card p-6{mt}">\n<h3 class="{size} font-medium mb-3 flex items-center gap-2">'
            f'<i class="fa-solid {icon} text-brand" aria-hidden="true"></i> {html.escape(title)}</h3>\n{body_html}\n</div>')


def quiz_card(sid: str) -> str:
    parts = []
    for n, (q, opts, ans, why) in enumerate(QUIZZES[sid], start=1):
        qid = f"quiz-s{sid}-q{n:02d}"
        buttons = "\n".join(
            f'<button type="button" class="quiz-option" data-option="{l}">{md_inline(o)}</button>'
            for l, o in zip("abc", opts))
        parts.append(
            f'<div class="quiz-question mb-6" id="{qid}" data-answer="{ans}">\n'
            f'<p class="font-medium text-gray-900 mb-3">{md_inline(q)}</p>\n'
            f'<div class="space-y-2" role="group" aria-label="Réponses à la question {n}">\n{buttons}\n</div>\n'
            f'<p class="quiz-feedback text-sm font-medium text-gray-900 mt-3" aria-live="polite" hidden></p>\n'
            f'<p class="quiz-explain text-sm text-gray-700 mt-1" hidden>{md_inline(why)}</p>\n</div>')
    parts.append('<p class="text-sm text-gray-600">Score de la session : <span data-quiz-score>0 / 0</span> '
                 '(bonnes réponses au premier essai). Ce quiz n\'est pas noté : il vous sert à vérifier votre compréhension '
                 'avant de répondre aux questions à rendre.</p>')
    return card("Quiz éclair (auto-évaluation)", ICONS["quiz"], "\n".join(parts), False)


def md_inline(text: str) -> str:
    escaped = html.escape(text, quote=False)
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", escaped)


def split_h(md: str, level: int):
    """Split Markdown on headings of the given level, ignoring fenced code."""
    lines, sections, title, buf, fence = md.split("\n"), [], None, [], False
    marker = "#" * level + " "
    for line in lines:
        if line.startswith("```"):
            fence = not fence
        if not fence and line.startswith(marker):
            sections.append((title, "\n".join(buf)))
            title, buf = line[len(marker):].strip(), []
        else:
            buf.append(line)
    sections.append((title, "\n".join(buf)))
    return sections


def build_panels(sid: str, md: str):
    """Return a list of (section, title, html) panels."""
    panels = []
    top = split_h(md, 1)
    # top[0] = text before the first H1 ; top[1] = the page title section
    intro_title, intro_body = top[1]
    head_parts = split_h(intro_body, 2)
    meta = head_parts[0][1].replace("\n---\n", "\n").strip().strip("-").strip()
    objectives = card("Objectifs et organisation", ICONS["objectifs"], md_to_html(meta), True)
    for t, b in head_parts[1:]:
        objectives += "\n" + card(t, ICONS["info"], md_to_html(b.replace("\n---\n", "\n")), False)
    if sid in QUIZZES:
        objectives_title = "Prérequis et objectifs"
    else:
        objectives_title = "Présentation"
    panels.append(("intro", objectives_title, objectives))

    for h1_title, h1_body in top[2:]:
        h1_body = h1_body.replace("\n---\n", "\n")
        if h1_title.startswith("Partie A"):
            for t, b in split_h(h1_body, 2)[1:]:
                if t.startswith("A.") and "Quiz" in t:
                    body = md_to_html(b)
                    html_ = card("Questions à rendre avec le compte rendu", ICONS["livrable"], body, True)
                    html_ += "\n" + quiz_card(sid)
                    panels.append(("cours", "Cours — Quiz et questions", html_))
                else:
                    clean = re.sub(r"^A\.\d+\s*", "", t)
                    panels.append(("cours", f"Cours — {clean}", card(clean, ICONS["cours"], md_to_html(b), True)))
        elif h1_title.startswith("Partie B"):
            parts = split_h(h1_body, 2)
            preface = parts[0][1].strip()
            for i, (t, b) in enumerate(parts[1:]):
                m = re.match(r"Étape (\d+)\s*:\s*(.*)", t)
                if m:
                    title = f"Étape {m.group(1)} — {m.group(2)}"
                    body = b if not (i == 0 and preface) else preface + "\n\n" + b
                    panels.append(("atelier", title, card(title, ICONS["etape"], md_to_html(body), True)))
                else:
                    panels.append(("atelier", t, card(t, ICONS["depannage"], md_to_html(b), True)))
        elif h1_title.startswith("Rendu"):
            panels.append(("fin", "Livrable", card(h1_title, ICONS["livrable"], md_to_html(h1_body), True)))
        elif h1_title.startswith("Bonus"):
            panels.append(("fin", "Défi (bonus)", card(h1_title, ICONS["defi"], md_to_html(h1_body), True)))
    return panels


def build_flat_panels(md: str, section: str):
    """Pages without Cours/Atelier split (session 00, mini-projet): one panel per H2."""
    top = split_h(md, 1)
    body = top[1][1] if len(top) > 1 else md
    parts = split_h(body, 2)
    panels = [("intro", "Présentation", card("Présentation", ICONS["objectifs"], md_to_html(parts[0][1]), True))]
    for t, b in parts[1:]:
        m = re.match(r"Étape (\d+)\s*(?:\([^)]*\))?\s*:\s*(.*)", t)
        title = f"Étape {m.group(1)} — {m.group(2)}" if m else t
        panels.append((section, title, card(title, ICONS["etape"] if m else ICONS["info"], md_to_html(b), True)))
    return panels


SECTION_LABELS = {"intro": None, "cours": "Cours (08h30)", "atelier": "Atelier (10h10)", "fin": "Rendu",
                  "prep": "Préparation", "projet": "Mini-projet"}


def render_page(s, panels):
    page = TEMPLATE
    short = s["title"]
    page = page.replace("<title>Session XX - Titre de la session - IAM2 React Native</title>",
                        f"<title>{html.escape(short)} - {CLASS} {COURSE}</title>")
    page = page.replace("IAM2 - React Native</p>", f"{CLASS} - {COURSE}</p>", 1)
    page = page.replace("Développement multiplateforme avec React Native (Expo)</h1>", f"{COURSE}</h1>", 1)
    page = page.replace('id="sidebar-session-title">Session XX - Titre de la session<',
                        f'id="sidebar-session-title">{html.escape(short)}<')
    page = page.replace("Session XX - IAM2 React Native</p>", f"{html.escape(short.split(' - ')[0])} - {CLASS} {COURSE}</p>")
    page = re.sub(r'(<h2 id="current-step-title"[^>]*>).*?(</h2>)', lambda m: m.group(1) + html.escape(panels[0][1]) + m.group(2), page)

    nav, current = [], None
    for n, (section, title, _) in enumerate(panels, start=1):
        if section != current:
            current = section
            label = SECTION_LABELS.get(section)
            if label:
                nav.append(f'<li data-nav-section="{section}" class="px-5 pt-4 pb-1 text-xs uppercase tracking-wide text-gray-500">{label}</li>')
        nav.append(
            f'<li>\n<a href="#step-{n}" class="step-link flex items-center gap-3 px-5 py-3 hover:bg-sidebar-hover" data-step="step-{n}">\n'
            f'<span class="step-marker rounded-full bg-white/10 flex items-center justify-center text-xs">\n'
            f'<span class="marker-number">{n}</span>\n'
            f'<i class="marker-check fa-solid fa-check items-center justify-center text-brand" aria-hidden="true"></i>\n</span>\n'
            f'<span>{html.escape(title)}</span>\n</a>\n</li>')
    page = re.sub(r'(<ul id="step-nav-list">).*?(</ul>)', lambda m: m.group(1) + "\n" + "\n".join(nav) + "\n" + m.group(2), page, flags=re.S)

    sections = []
    for n, (_, title, body) in enumerate(panels, start=1):
        active = " is-active" if n == 1 else ""
        sections.append(f'<section id="step-{n}" class="step-panel{active}" data-title="{html.escape(title)}">\n{body}\n</section>')
    start = page.index('<div class="max-w-4xl mx-auto px-4 md:px-6 py-8 space-y-6">')
    start = page.index(">", start) + 1
    end = page.index("</main>")
    end = page.rindex("</div>", start, end)
    page = page[:start] + "\n" + "\n\n".join(sections) + "\n" + page[end:]
    page = add_assets(page)
    # Remove the template's authoring comment.
    page = re.sub(r"<!--\s*Codelab skeleton template.*?-->\n", "", page, flags=re.S)
    return page


ASSETS_CSS = '<link rel="stylesheet" href="assets/sims.css">\n</head>'
ASSETS_JS = '<script src="assets/sims.js"></script>\n</body>'


def add_assets(page):
    return page.replace("</head>", ASSETS_CSS, 1).replace("</body>", ASSETS_JS, 1)


SIM_CARDS = [
    ("01", "boot", "Séance 1", "La séquence de démarrage", "De la ROM au shell, sur Linux embarqué puis sur Android."),
    ("01", "stack", "Séance 1", "Suivre une photo dans la pile Android", "De l'application jusqu'au capteur, couche par couche."),
    ("02", "cores", "Séance 2", "Cœurs big.LITTLE", "Où placer chaque thread pour tenir l'échéance sans vider la batterie."),
    ("02", "sched", "Séance 2", "Simulateur RM et EDF", "Vos propres tâches, un diagramme de Gantt animé et les tests d'ordonnançabilité."),
    ("02", "inversion", "Séance 2", "L'inversion de priorité", "Le bug de Mars Pathfinder, et l'héritage de priorité qui l'a corrigé."),
    ("02", "latency", "Séance 2", "cyclictest en direct", "Noyau standard contre PREEMPT_RT, au repos et sous charge."),
    ("03", "vmem", "Séance 3", "Défauts de page", "malloc ne donne pas de RAM : l'écriture, si."),
    ("03", "pressure", "Séance 3", "LMKD et zRAM", "Ouvrez des applications jusqu'à ce que le téléphone doive en tuer une."),
    ("04", "syscall", "Séance 4", "Le trajet d'un appel système", "De echo jusqu'à votre pilote /dev/iam, et retour."),
    ("04", "access", "Séance 4", "DAC puis SELinux", "Pourquoi root ne suffit pas sur un téléphone."),
]


def sim_link(sid, sim):
    md = (CONTENT / f"session-{sid}.md").read_text(encoding="utf-8")
    panels = build_panels(sid, md)
    for n, (_, _, body) in enumerate(panels, start=1):
        if f'data-sim="{sim}"' in body:
            return f"session-{sid}.html#step-{n}"
    return f"session-{sid}.html"


def render_index():
    page = INDEX_TEMPLATE
    page = re.sub(r"<title>.*?</title>", f"<title>{COURSE} - {CLASS}</title>", page, flags=re.S)
    page = re.sub(r'<meta name="description" content="[^"]*">',
                  f'<meta name="description" content="Codelabs du module {COURSE}, {CLASS}, Mastère professionnel Ingénierie des Applications Mobiles.">', page)
    header = f'''<div class="flex flex-col md:flex-row md:items-center gap-8"><div class="flex-1">
    <p class="text-xs uppercase tracking-wide text-gray-400">{CLASS} - Mastère professionnel Ingénierie des Applications Mobiles</p>
    <h1 class="text-2xl md:text-3xl font-medium mt-1">{COURSE}</h1>
    <p class="text-gray-300 mt-2">Architecture, ordonnancement et temps réel, mémoire, pilotes et sécurité - Buildroot, QEMU et l'émulateur Android</p>
    <div class="flex flex-wrap gap-4 mt-6 text-sm text-gray-300">
      <div class="flex items-center gap-2"><i class="fa-solid fa-chalkboard-user text-brand" aria-hidden="true"></i><span>{TEACHER}</span></div>
      <div class="flex items-center gap-2"><i class="fa-solid fa-calendar-days text-brand" aria-hidden="true"></i><span>Vendredi 8:30-13:20, du 08/01 au 05/02</span></div>
      <div class="flex items-center gap-2"><i class="fa-solid fa-location-dot text-brand" aria-hidden="true"></i><span>Cours en salle 2 (8:30-10:00), atelier au labo 9 (10:10-13:20)</span></div>
      <div class="flex items-center gap-2"><i class="fa-solid fa-microchip text-brand" aria-hidden="true"></i><span>Buildroot 2026.02 LTS - Linux 6.18 - QEMU aarch64</span></div>
      <div class="flex items-center gap-2"><i class="fa-solid fa-layer-group text-brand" aria-hidden="true"></i><span>4 séances + préparation + mini-projet</span></div>
    </div></div>
    <div class="flex justify-center md:pr-12 pt-6"><div class="os-hero-phone" role="img" aria-label="Un téléphone qui démarre : le journal du noyau défile à l'écran"><div class="os-hero-log" id="os-hero-log" aria-hidden="true"></div></div></div>
    </div>'''
    page = re.sub(r'(<header class="on-dark[^>]*>\s*<div[^>]*>\s*<button id="theme-toggle".*?</button>).*?(\s*</div>\s*</header>)',
                  lambda m: m.group(1) + "\n    " + header + m.group(2), page, count=1, flags=re.S)
    cards = []
    for s in SESSIONS:
        href = f"session-{s['id']}.html" if s["id"] != "mp" else "mini-projet.html"
        cards.append(f'''    <a href="{href}" class="session-card md-card p-5 flex flex-col gap-3 is-available">
      <div class="flex items-center justify-between">
        <span class="text-xs uppercase tracking-wide text-gray-500">{html.escape(s['label'])}</span>
        <span class="text-xs font-medium px-2 py-1 rounded-full flex items-center gap-1 bg-green-100 text-green-700"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Disponible</span>
      </div>
      <h3 class="font-medium text-gray-900">{html.escape(s['title'])}</h3>
      <p class="text-sm text-gray-600">{html.escape(s['mini'])}</p>
      <div class="text-sm text-brand flex items-center gap-2 mt-auto"><span>Ouvrir le codelab</span><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></div>
    </a>''')
    intro = ('<h2 class="text-lg font-medium mb-1">Séances du module</h2>\n'
             '  <p class="text-gray-600 text-sm mb-6">Chaque codelab commence par une partie Concepts (la théorie du cours et un quiz), '
             'puis une partie pratique commencée au labo et terminée chez vous. Le rendu est dû le jeudi suivant à 23h59.</p>\n')
    sims = "\n".join(
        f'    <a class="os-sim-card" href="{sim_link(sid, sim)}"><span class="k">{html.escape(k)}</span>'
        f'<span class="t">{html.escape(t)}</span><span class="d">{html.escape(d)}</span></a>'
        for sid, sim, k, t, d in SIM_CARDS)
    sims_block = ('<h2 class="text-lg font-medium mt-12 mb-1">Dix simulations pour voir la théorie bouger</h2>\n'
                  '  <p class="text-gray-600 text-sm mb-6">Chaque notion difficile du cours a sa simulation interactive, '
                  'intégrée au codelab. Manipulez-les avant de répondre au quiz.</p>\n'
                  '  <div class="os-sim-strip">\n' + sims + '\n  </div>\n')
    page = re.sub(r'<main class="max-w-6xl[^>]*>.*?</main>',
                  lambda m: '<main class="max-w-6xl mx-auto px-4 md:px-6 py-10">\n  ' + intro +
                  '  <div id="sessions-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">\n' +
                  "\n\n".join(cards) + "\n  </div>\n  " + sims_block + "</main>", page, count=1, flags=re.S)
    page = re.sub(r"<footer([^>]*)>.*?</footer>",
                  lambda m: f"<footer{m.group(1)}>\n  <p>{COURSE} - {CLASS} - ISET Sidi Bouzid - {TEACHER}</p>\n</footer>",
                  page, count=1, flags=re.S)
    return add_assets(page)


def main():
    DOCS.mkdir(exist_ok=True)
    (DOCS / ".nojekyll").touch()
    for s in SESSIONS:
        md = (CONTENT / s["file"]).read_text(encoding="utf-8")
        if s["id"] == "00":
            panels = build_flat_panels(md, "prep")
        elif s["id"] == "mp":
            panels = build_flat_panels(md, "projet")
        else:
            panels = build_panels(s["id"], md)
        out = "mini-projet.html" if s["id"] == "mp" else f"session-{s['id']}.html"
        (DOCS / out).write_text(render_page(s, panels), encoding="utf-8")
        print(f"{out}: {len(panels)} panneaux")
    (DOCS / "index.html").write_text(render_index(), encoding="utf-8")
    print("index.html")


if __name__ == "__main__":
    main()
