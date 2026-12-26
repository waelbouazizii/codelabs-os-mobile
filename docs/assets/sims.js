/* Interactive simulations for the mobile OS codelabs.
   No external library. Each <div class="sim" data-sim="NAME"></div> placed in
   a page is filled in by the matching builder below. All UI text is French. */
(function () {
  'use strict';

  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SVGNS = 'http://www.w3.org/2000/svg';

  /* ---------- small DOM helpers ---------- */
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    setAttrs(n, attrs);
    append(n, kids);
    return n;
  }
  function sv(tag, attrs, kids) {
    var n = document.createElementNS(SVGNS, tag);
    setAttrs(n, attrs);
    append(n, kids);
    return n;
  }
  function setAttrs(n, attrs) {
    if (!attrs) return;
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'class') n.setAttribute('class', v);
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
  }
  function append(n, kids) {
    if (kids === null || kids === undefined) return;
    if (!Array.isArray(kids)) kids = [kids];
    kids.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function btn(label, onclick, cls) { return el('button', { type: 'button', class: 'sim-btn' + (cls ? ' ' + cls : ''), text: label, onclick: onclick }); }
  function chip(label, pressed, onclick) { return el('button', { type: 'button', class: 'sim-chip', 'aria-pressed': pressed ? 'true' : 'false', text: label, onclick: onclick }); }
  function setPressed(group, active) { group.forEach(function (b) { b.setAttribute('aria-pressed', b === active ? 'true' : 'false'); }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, REDUCED ? 0 : ms); }); }
  function stat(label) {
    var b = el('b', { text: '-' });
    return { node: el('div', { class: 'sim-stat' }, [b, el('span', { text: label })]), set: function (v) { b.textContent = v; } };
  }
  function fr(x, d) { return x.toFixed(d === undefined ? 2 : d).replace('.', ','); }

  function frame(root, title, foot) {
    clear(root);
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Simulation : ' + title);
    var body = el('div', { class: 'sim-body' });
    append(root, [
      el('div', { class: 'sim-head' }, [el('span', { class: 'sim-badge', text: 'Simulation' }), el('p', { class: 'sim-title', text: title })]),
      body,
      foot ? el('div', { class: 'sim-foot', html: foot }) : null
    ]);
    return body;
  }

  /* Small burst of coloured dots, used to celebrate a right answer. */
  function burst(target) {
    if (REDUCED || !target) return;
    var box = el('span', { class: 'sim-burst', 'aria-hidden': 'true' });
    var colors = ['var(--t1)', 'var(--t2)', 'var(--t3)', 'var(--t4)', 'var(--warn)'];
    for (var i = 0; i < 18; i++) {
      var a = (Math.PI * 2 * i) / 18, d = 40 + Math.random() * 40;
      var dot = el('i');
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty('--dx', Math.cos(a) * d + 'px');
      dot.style.setProperty('--dy', Math.sin(a) * d + 'px');
      box.appendChild(dot);
    }
    target.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 900);
  }

  /* "Predict first": a question shown before the simulation runs.
     opts: { q, choices: [..], answer: index, why, onAnswer(index) } */
  function predict(body, opts) {
    var fb = el('p', { class: 'sim-predict-fb', 'aria-live': 'polite' });
    var buttons = opts.choices.map(function (c, i) {
      return el('button', { type: 'button', class: 'sim-chip', text: c, onclick: function () { choose(i); } });
    });
    var box = el('div', { class: 'sim-predict' }, [
      el('div', { class: 'sim-predict-q' }, [el('span', { class: 'sim-predict-tag', text: 'Prédisez d’abord' }), el('span', { text: opts.q })]),
      el('div', { class: 'sim-predict-choices' }, buttons), fb
    ]);
    function choose(i) {
      buttons.forEach(function (b, j) {
        b.disabled = true;
        b.classList.toggle('right', j === opts.answer);
        b.classList.toggle('wrong', j === i && i !== opts.answer);
      });
      var ok = i === opts.answer;
      fb.className = 'sim-predict-fb ' + (ok ? 'ok' : 'bad');
      fb.textContent = (ok ? 'Bonne intuition. ' : 'Pas tout à fait : la bonne réponse est « ' + opts.choices[opts.answer] + ' ». ') + opts.why + ' Regardez la simulation le confirmer.';
      if (ok) burst(box);
      if (opts.onAnswer) opts.onAnswer(i);
    }
    body.insertBefore(box, body.firstChild);
    return box;
  }

  /* A cancellable runner: each new run cancels the previous one. */
  function Runner() { this.id = 0; }
  Runner.prototype.start = function () { this.id += 1; return this.id; };
  Runner.prototype.alive = function (id) { return id === this.id; };

  /* ======================================================================
     S01 - Boot sequence
     ====================================================================== */
  var BOOT = {
    linux: {
      name: 'Linux embarqué (Buildroot sur QEMU)',
      stages: [
        { t: 'ROM de démarrage', s: 'Mise sous tension', d: 'Le processeur exécute un code figé en ROM. Ici, QEMU joue ce rôle et charge directement le noyau en mémoire.', log: [['d', '[    0.000000] Booting Linux on physical CPU 0x0000000000 [0x411fd070]']], ms: 0 },
        { t: 'Chargeur', s: 'Bootloader', d: 'Sur une vraie carte, U-Boot initialise la RAM, lit le noyau et le device tree, puis lui passe la main avec une ligne de commande.', log: [['d', '[    0.000000] Machine model: linux,dummy-virt'], ['', '[    0.000000] Kernel command line: rootwait root=/dev/vda console=ttyAMA0']], ms: 40 },
        { t: 'Noyau', s: 'Initialisation', d: 'Le noyau prépare la mémoire, démarre l’ordonnanceur et les interruptions, puis sonde les pilotes compilés dedans (disque virtio, port série, réseau).', log: [['', '[    0.000000] Memory: 101560K/131072K available'], ['', '[    0.011345] sched_clock: 56 bits at 62MHz'], ['', '[    0.340112] virtio_blk virtio1: [vda] 122880 512-byte logical blocks'], ['', '[    0.402981] Serial: AMBA PL011 UART driver']], ms: 600 },
        { t: 'Racine', s: 'Montage du rootfs', d: 'Le noyau monte le système de fichiers racine indiqué par root=. Sans lui, il s’arrête sur un kernel panic.', log: [['k', '[    0.712004] EXT4-fs (vda): mounted filesystem with ordered data mode'], ['', '[    0.715320] VFS: Mounted root (ext4 filesystem) on device 254:0.']], ms: 180 },
        { t: 'init', s: 'PID 1', d: 'Le noyau lance /sbin/init, premier processus de l’espace utilisateur. BusyBox init lit /etc/inittab puis lance /etc/init.d/rcS.', log: [['', '[    0.731892] Run /sbin/init as init process'], ['k', 'Starting syslogd: OK'], ['k', 'Starting network: OK'], ['w', 'Bonjour IAM1 : démarré en 1.27 s']], ms: 450 },
        { t: 'Shell', s: 'Connexion', d: 'getty affiche l’invite de connexion sur la console série. Le système est prêt.', log: [['', ''], ['', 'Welcome to Buildroot'], ['k', 'buildroot login: root'], ['', '# ']], ms: 250 }
      ]
    },
    android: {
      name: 'Android (téléphone)',
      stages: [
        { t: 'Boot ROM', s: 'Racine de confiance', d: 'Code figé dans la puce. Il vérifie la signature du chargeur suivant : c’est le début de la chaîne de confiance (Verified Boot).', log: [['d', 'PBL: secure boot enabled, image authenticated']], ms: 0 },
        { t: 'Chargeur', s: 'ABL / fastboot', d: 'Le chargeur Android vérifie boot.img avec AVB, choisit le slot A ou B, puis lance le noyau. L’état est publié dans ro.boot.verifiedbootstate.', log: [['', 'ABL: slot _a, AVB verification OK'], ['k', 'ro.boot.verifiedbootstate=green']], ms: 400 },
        { t: 'Noyau', s: 'GKI + modules', d: 'Le noyau générique (GKI) charge les modules du fabricant (pilotes écran, modem, caméra) depuis la partition vendor_dlkm.', log: [['', '[    0.512] Linux version 6.6 (android15-6.6)'], ['', '[    1.204] modules loaded from vendor_dlkm']], ms: 900 },
        { t: 'init', s: 'PID 1, init.rc', d: 'init monte les partitions, charge la politique SELinux, puis lit les fichiers init.rc et démarre les services natifs : ueventd, logd, servicemanager, les HAL.', log: [['', 'init: Loading SELinux policy'], ['k', 'init: starting service \'servicemanager\''], ['k', 'init: starting service \'vendor.camera-provider\'']], ms: 1200 },
        { t: 'Zygote', s: 'ART préchargé', d: 'Zygote démarre ART et précharge les classes du framework. Chaque application sera un fork de Zygote : son démarrage est ainsi bien plus rapide.', log: [['', 'Zygote: Preloading classes...'], ['k', 'Zygote: Preloading finished in 1820ms']], ms: 1800 },
        { t: 'system_server', s: 'Lanceur', d: 'Zygote lance system_server (ActivityManager, PackageManager, WindowManager...), puis le lanceur s’affiche. Le téléphone est utilisable.', log: [['k', 'SystemServer: Entered the Android system server!'], ['k', 'ActivityManager: Start proc com.android.launcher3'], ['w', 'BOOT_COMPLETED']], ms: 2400 }
      ]
    }
  };

  function simBoot(root) {
    var body = frame(root, 'La séquence de démarrage, étape par étape',
      'Les lignes de journal sont représentatives, pas copiées d’un vrai démarrage. Dans l’étape 1 de l’atelier, comparez-les avec ce qu’affiche votre propre système.');
    var mode = 'linux', idx = -1, run = new Runner(), clock = 0;
    var pipe = el('div', { class: 'sim-pipeline' });
    var bar = el('i');
    var prog = el('div', { class: 'sim-progress', 'aria-hidden': 'true' }, bar);
    var consoleBox = el('div', { class: 'sim-console', 'aria-live': 'polite', 'aria-label': 'Console série' });
    var explain = el('div', { class: 'sim-panel sim-explain' });
    var tStat = stat('temps écoulé (simulé)');
    var chips = [];
    var cLinux = chip('Linux embarqué', true, function () { setMode('linux', cLinux); });
    var cAndroid = chip('Android', false, function () { setMode('android', cAndroid); });
    chips.push(cLinux, cAndroid);
    var bPlay = btn('Démarrer', function () { play(); }, 'primary');
    var bStep = btn('Étape suivante', function () { run.start(); step(); });
    var bReset = btn('Recommencer', function () { reset(); });
    var fault = 'none';
    var FAULTS = {
      none: null,
      root: { at: 3, lines: [['e', '[    0.712004] VFS: Cannot open root device "vdb" or unknown-block(0,0): error -6'], ['e', '[    0.712900] Please append a correct "root=" boot option'], ['e', '[    0.713511] Kernel panic - not syncing: VFS: Unable to mount root fs on unknown-block(0,0)'], ['d', '[    0.714002] ---[ end Kernel panic ]---']],
        t: 'Kernel panic : pas de système de fichiers racine', d: 'La ligne de commande désigne /dev/vdb, qui n’existe pas. Le noyau a tout initialisé, mais sans rootfs il n’a aucun programme à lancer : il s’arrête. Dans l’atelier, c’est ce qui arrive si start-qemu.sh ne trouve pas rootfs.ext4.' },
      init: { at: 4, lines: [['', '[    0.731892] Run /sbin/init as init process'], ['e', '[    0.732400] Failed to execute /sbin/init (error -2)'], ['e', '[    0.733120] Kernel panic - not syncing: No working init found.  Try passing init= option to kernel.']],
        t: 'Kernel panic : aucun init', d: 'Le rootfs est monté, mais /sbin/init est absent ou n’est pas exécutable. Sans PID 1, le noyau ne peut rien faire de plus. Si init se termine plus tard, c’est aussi un kernel panic : PID 1 ne doit jamais mourir.' }
    };
    var fChips = [];
    var fNone = chip('Aucune', true, function () { setFault('none', fNone); });
    var fRoot = chip('rootfs introuvable', false, function () { setFault('root', fRoot); });
    var fInit = chip('/sbin/init supprimé', false, function () { setFault('init', fInit); });
    fChips.push(fNone, fRoot, fInit);
    var faultRow = el('div', { class: 'sim-controls' }, [el('span', { class: 'sim-label', text: 'Provoquer une panne :' }), fNone, fRoot, fInit]);
    function setFault(f, b) { fault = f; setPressed(fChips, b); reset(); }
    append(body, [
      el('div', { class: 'sim-controls' }, [el('span', { class: 'sim-label', text: 'Système :' }), cLinux, cAndroid, el('span', { class: 'sim-sep' }), bPlay, bStep, bReset]),
      faultRow,
      pipe, prog,
      el('div', { class: 'sim-grid2' }, [consoleBox, el('div', {}, [explain, el('div', { class: 'sim-stats' }, [tStat.node])])])
    ]);

    function stages() { return BOOT[mode].stages; }
    function drawPipe() {
      clear(pipe);
      stages().forEach(function (s, i) {
        var cls = 'sim-stage' + (i < idx ? ' done' : '') + (i === idx ? ' active' : '');
        append(pipe, el('div', { class: cls, 'aria-current': i === idx ? 'step' : null }, [el('span', { class: 'n', text: (i + 1) + '. ' + s.s }), s.t]));
      });
      bar.style.width = ((idx + 1) / stages().length * 100) + '%';
    }
    function setMode(m, b) {
      mode = m; setPressed(chips, b);
      faultRow.style.display = m === 'linux' ? '' : 'none';
      if (m !== 'linux') { fault = 'none'; setPressed(fChips, fNone); }
      reset();
    }
    function reset() {
      run.start(); idx = -1; clock = 0; failed = false; clear(consoleBox);
      append(consoleBox, el('span', { class: 'd', text: '-- ' + BOOT[mode].name + ' : appuyez sur Démarrer --\n' }));
      explain.innerHTML = '';
      append(explain, [el('h5', { text: 'Avant la mise sous tension' }), el('p', { text: 'Tout est éteint : la RAM est vide. Chaque étape va charger et lancer la suivante.' })]);
      tStat.set('0,00 s'); drawPipe(); bStep.disabled = false;
    }
    var failed = false;
    function step(id) {
      if (failed || idx >= stages().length - 1) return Promise.resolve(false);
      idx += 1;
      var s = stages()[idx];
      var F = FAULTS[fault];
      if (F && F.at === idx) {
        failed = true;
        clock += s.ms;
        drawPipe();
        pipe.children[idx].classList.remove('active');
        pipe.children[idx].classList.add('failed');
        explain.innerHTML = '';
        append(explain, [el('h5', { text: F.t }), el('p', { text: F.d })]);
        tStat.set(fr(clock / 1000) + ' s');
        bStep.disabled = true;
        return typeLines(F.lines, id).then(function () { return false; });
      }
      clock += s.ms;
      drawPipe();
      explain.innerHTML = '';
      append(explain, [el('h5', { text: (idx + 1) + '. ' + s.t + ' : ' + s.s }), el('p', { text: s.d })]);
      tStat.set(fr(clock / 1000) + ' s');
      if (idx === stages().length - 1) bStep.disabled = true;
      return typeLines(s.log, id).then(function () { return true; });
    }
    function typeLines(lines, id) {
      var p = Promise.resolve();
      lines.forEach(function (ln) {
        p = p.then(function () {
          if (id !== undefined && !run.alive(id)) return;
          var span = el('span', { class: ln[0] + ' sim-cursor' });
          consoleBox.appendChild(span);
          var text = ln[1], i = 0;
          return new Promise(function (resolve) {
            function tick() {
              if (id !== undefined && !run.alive(id)) { span.classList.remove('sim-cursor'); resolve(); return; }
              i = REDUCED ? text.length : Math.min(text.length, i + 3);
              span.textContent = text.slice(0, i);
              consoleBox.scrollTop = consoleBox.scrollHeight;
              if (i >= text.length) { span.classList.remove('sim-cursor'); consoleBox.appendChild(document.createTextNode('\n')); resolve(); }
              else setTimeout(tick, 12);
            }
            tick();
          });
        });
      });
      return p;
    }
    function play() {
      if (failed || idx >= stages().length - 1) reset();
      var id = run.start();
      (function loop() {
        if (!run.alive(id)) return;
        step(id).then(function (more) { if (more) wait(650).then(loop); });
      })();
    }
    predict(body, {
      q: 'Le noyau démarre, mais l’option root= désigne un disque qui n’existe pas. Que se passe-t-il ?',
      choices: ['Il lance quand même un shell', 'Kernel panic : tout s’arrête', 'Le bootloader redémarre en boucle'],
      answer: 1,
      why: 'Sans système de fichiers racine, le noyau n’a aucun programme à exécuter.',
      onAnswer: function () { setMode('linux', cLinux); setFault('root', fRoot); play(); }
    });
    reset();
  }

  /* ======================================================================
     S01 - Android stack, follow a photo
     ====================================================================== */
  var LAYERS = [
    { n: 'Applications', tag: 'Kotlin / Java', c: '#0f9d8a', d: 'Votre application appareil photo. Elle ne connaît que l’API publique du framework : elle ne sait pas quel capteur est monté.', go: 'L’utilisateur appuie sur le déclencheur : l’application appelle CameraCaptureSession.capture().', back: 'L’application reçoit l’image et l’affiche. Elle n’a jamais touché le matériel.' },
    { n: 'Framework Android', tag: 'API Java', c: '#1a73e8', d: 'Les services système (CameraManager, ActivityManager, WindowManager) tournent dans system_server ou dans des démons dédiés comme cameraserver.', go: 'La requête traverse le Binder (IPC) jusqu’au service cameraserver, qui vérifie la permission CAMERA.', back: 'cameraserver remet l’image à l’application par une zone de mémoire partagée, sans copie.' },
    { n: 'ART et bibliothèques natives', tag: 'C / C++', c: '#5e35b1', d: 'Le runtime ART exécute le bytecode des applications. Les bibliothèques natives (libc Bionic, OpenGL ES, Media) font le travail lourd.', go: 'Le code natif de cameraserver prépare les tampons d’image.', back: 'Les bibliothèques média peuvent encoder l’image en JPEG avec l’accélérateur matériel.' },
    { n: 'HAL', tag: 'Interface AIDL', c: '#e8710a', d: 'La couche d’abstraction matérielle fixe une interface stable. Chaque fabricant fournit sa propre implémentation, sans modifier le framework.', go: 'La HAL caméra du fabricant traduit la requête générique en réglages précis pour ce capteur.', back: 'La HAL renvoie l’image dans le format standard attendu par le framework.' },
    { n: 'Noyau Linux', tag: 'Pilotes', c: '#d81b60', d: 'Le noyau gère processus, mémoire, sécurité et pilotes. Le pilote caméra (V4L2) parle au matériel par des registres et des interruptions.', go: 'La HAL ouvre /dev/video0 et envoie un ioctl : le pilote programme le capteur.', back: 'Le capteur lève une interruption : l’image est prête dans la mémoire DMA.' },
    { n: 'Matériel', tag: 'SoC', c: '#5f6368', d: 'Le processeur, le capteur photo, le processeur d’image (ISP), le modem, la mémoire. Tout ce que les couches au-dessus cachent.', go: 'Le capteur expose, l’ISP traite les pixels.', back: '' }
  ];

  function simStack(root) {
    var body = frame(root, 'La pile Android : suivez une photo de haut en bas',
      'Cliquez sur une couche pour la décrire, ou lancez le trajet complet. Chaque couche ne parle qu’à ses voisines : c’est ce qui permet de changer de capteur sans toucher aux applications.');
    var run = new Runner();
    var stack = el('div', { class: 'sim-stack' });
    var token = el('div', { class: 'sim-token', 'aria-hidden': 'true' });
    token.style.display = 'none';
    stack.appendChild(token);
    var explain = el('div', { class: 'sim-panel sim-explain', 'aria-live': 'polite' });
    var logBox = el('ol', { class: 'sim-label', style: 'margin:.6rem 0 0; padding-left:1.2rem' });
    var nodes = LAYERS.map(function (L, i) {
      var b = el('button', { type: 'button', class: 'sim-layer', style: 'background:' + L.c, onclick: function () { run.start(); select(i); } },
        [el('span', {}, [el('strong', { text: L.n })]), el('span', { class: 'tag', text: L.tag })]);
      stack.appendChild(b);
      return b;
    });
    var bGo = btn('Prendre une photo', function () { trip(); }, 'primary');
    append(body, [
      el('div', { class: 'sim-controls' }, [bGo, el('span', { class: 'sim-label', text: 'ou cliquez sur une couche' })]),
      el('div', { class: 'sim-grid2' }, [stack, el('div', {}, [explain, logBox])])
    ]);
    function select(i, text) {
      nodes.forEach(function (n, j) { n.classList.toggle('sel', i === j); });
      explain.innerHTML = '';
      append(explain, [el('h5', { text: LAYERS[i].n }), el('p', { text: text || LAYERS[i].d })]);
    }
    function moveToken(i) {
      var n = nodes[i];
      token.style.display = 'block';
      token.style.top = (n.offsetTop + n.offsetHeight / 2 - 8) + 'px';
      n.classList.remove('hit'); void n.offsetWidth; n.classList.add('hit');
    }
    function trip() {
      var id = run.start();
      clear(logBox);
      var order = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0];
      var p = Promise.resolve();
      order.forEach(function (i, k) {
        p = p.then(function () {
          if (!run.alive(id)) return;
          var down = k <= 5;
          var text = down ? LAYERS[i].go : LAYERS[i].back;
          moveToken(i);
          select(i, text);
          if (text) append(logBox, el('li', { text: LAYERS[i].n + ' : ' + text }));
          return wait(1100);
        });
      });
      p.then(function () { if (run.alive(id)) token.style.display = 'none'; });
    }
    predict(body, {
      q: 'Un fabricant remplace le capteur photo de son téléphone. Quel code doit-il réécrire ?',
      choices: ['L’application appareil photo', 'Le framework Android', 'La HAL caméra et le pilote'],
      answer: 2,
      why: 'Tout ce qui est au-dessus de la HAL ne voit qu’une interface stable : seul le code sous cette interface dépend du capteur.',
      onAnswer: function () { trip(); }
    });
    select(0);
  }

  /* ======================================================================
     S02 - big.LITTLE: placing threads on cores
     ====================================================================== */
  function simCores(root) {
    var body = frame(root, 'Cœurs big.LITTLE : où placer chaque thread ?',
      'Les cœurs LITTLE consomment peu mais calculent lentement ; les cœurs big font l’inverse. L’ordonnanceur de Linux sur téléphone (EAS, Energy Aware Scheduling) choisit le cœur qui finit le travail à temps avec le moins d’énergie. Valeurs illustratives.');
    var CORES = [
      { n: 'LITTLE 0', speed: 1, power: 1 }, { n: 'LITTLE 1', speed: 1, power: 1 },
      { n: 'LITTLE 2', speed: 1, power: 1 }, { n: 'LITTLE 3', speed: 1, power: 1 },
      { n: 'big 0', speed: 3, power: 6 }, { n: 'big 1', speed: 3, power: 6 }
    ];
    var TASKS = [
      { n: 'Musique', w: 6, c: 'var(--t2)' }, { n: 'Synchro mail', w: 4, c: 'var(--t1)' },
      { n: 'Interface (60 i/s)', w: 9, c: 'var(--t3)', urgent: true }, { n: 'Jeu 3D', w: 30, c: 'var(--t4)', urgent: true },
      { n: 'Capteur pas', w: 2, c: '#3c78d8' }
    ];
    var policy = 'eas', run = new Runner();
    var svgW = 720, rowH = 30, top = 22;
    var svg = sv('svg', { class: 'sim-gantt', viewBox: '0 0 ' + svgW + ' ' + (top + CORES.length * rowH + 26), role: 'img', 'aria-labelledby': 'sim-cores-t', style: 'max-width:820px' }, [sv('title', { id: 'sim-cores-t', text: 'Occupation des six cœurs au cours du temps' })]);
    var eStat = stat('énergie consommée'), lStat = stat('travaux urgents en retard'), tStat = stat('durée totale');
    var cE = chip('EAS (économe et réactif)', true, function () { policy = 'eas'; setPressed(pc, cE); go(); });
    var cB = chip('Tout sur les cœurs big', false, function () { policy = 'big'; setPressed(pc, cB); go(); });
    var cL = chip('Tout sur les cœurs LITTLE', false, function () { policy = 'little'; setPressed(pc, cL); go(); });
    var cY = chip('À vous de placer', false, function () { policy = 'you'; setPressed(pc, cY); go(); });
    var pc = [cE, cB, cL, cY];
    var mine = TASKS.map(function () { return 'little'; });
    var placeBox = el('div', { class: 'sim-place' }, TASKS.map(function (t, i) {
      return el('label', {}, [t.n + (t.urgent ? ' (urgent)' : ''),
        el('select', { 'aria-label': 'Cœur pour ' + t.n, onchange: function (e) { mine[i] = e.target.value; policy = 'you'; setPressed(pc, cY); go(); } },
          [el('option', { value: 'little', text: 'LITTLE' }), el('option', { value: 'big', text: 'big' })])]);
    }));
    var best = null;
    var verdict = el('p', { class: 'sim-verdict', 'aria-live': 'polite' });
    append(body, [
      el('div', { class: 'sim-controls' }, [el('span', { class: 'sim-label', text: 'Politique :' }), cE, cB, cL, cY, el('span', { class: 'sim-sep' }), btn('Rejouer', function () { go(); }, 'primary')]),
      el('div', { class: 'sim-label', style: 'margin:-.3rem 0 .4rem', text: 'Votre placement (choisissez un type de cœur pour chaque thread) :' }),
      placeBox,
      el('div', { style: 'overflow-x:auto' }, el('div', { style: 'min-width:560px' }, svg)),
      el('div', { class: 'sim-stats' }, [eStat.node, lStat.node, tStat.node]), verdict
    ]);

    function place() {
      // Returns [{task, core, start, end}] and statistics.
      var free = CORES.map(function () { return 0; });
      var out = [], late = 0, energy = 0;
      TASKS.forEach(function (t, ti) {
        var cand = CORES.map(function (c, i) { return i; }).filter(function (i) {
          if (policy === 'you') return mine[ti] === 'big' ? CORES[i].speed > 1 : CORES[i].speed === 1;
          if (policy === 'big') return CORES[i].speed > 1;
          if (policy === 'little') return CORES[i].speed === 1;
          if (policy === 'eas') return t.urgent && t.w > 12 ? CORES[i].speed > 1 : CORES[i].speed === 1;
          return true;
        });
        cand.sort(function (a, b) { return free[a] - free[b]; });
        var ci = cand[0], c = CORES[ci];
        var dur = t.w / c.speed, start = free[ci], end = start + dur;
        free[ci] = end;
        energy += dur * c.power;
        if (t.urgent && end > 12) late += 1;
        out.push({ t: t, core: ci, start: start, end: end });
      });
      return { jobs: out, energy: energy, late: late, span: Math.max.apply(null, free) };
    }
    function go() {
      var id = run.start();
      var r = place();
      while (svg.childNodes.length > 1) svg.removeChild(svg.lastChild);
      var maxT = 32, x0 = 90, sx = (svgW - x0 - 10) / maxT;
      CORES.forEach(function (c, i) {
        var y = top + i * rowH;
        svg.appendChild(sv('text', { x: 6, y: y + 19, text: c.n }));
        svg.appendChild(sv('rect', { x: x0, y: y + 3, width: maxT * sx, height: rowH - 6, rx: 5, fill: 'none', class: 'axis' }));
      });
      // deadline for urgent work
      svg.appendChild(sv('line', { x1: x0 + 12 * sx, x2: x0 + 12 * sx, y1: top - 6, y2: top + CORES.length * rowH, stroke: 'var(--bad)', 'stroke-dasharray': '5 4', 'stroke-width': 2 }));
      svg.appendChild(sv('text', { x: x0 + 12 * sx + 4, y: top - 8, text: 'échéance des travaux urgents', fill: 'var(--bad)' }));
      for (var t = 0; t <= maxT; t += 4) {
        svg.appendChild(sv('text', { x: x0 + t * sx - 4, y: top + CORES.length * rowH + 16, class: 'tick', text: String(t) }));
      }
      var p = Promise.resolve();
      r.jobs.forEach(function (j) {
        p = p.then(function () {
          if (!run.alive(id)) return;
          var y = top + j.core * rowH + 4;
          var w = Math.max(2, (Math.min(j.end, maxT) - j.start) * sx);
          var g = sv('g', { class: 'cell', opacity: 0 }, [
            sv('rect', { x: x0 + j.start * sx, y: y, width: w, height: rowH - 8, rx: 5, fill: j.t.c }),
            sv('text', { x: x0 + j.start * sx + 6, y: y + 15, fill: '#fff', text: j.t.n + (j.end > maxT ? ' ...' : '') })
          ]);
          svg.appendChild(g);
          return wait(30).then(function () { g.setAttribute('opacity', 1); return wait(420); });
        });
      });
      p.then(function () {
        if (!run.alive(id)) return;
        eStat.set(fr(r.energy, 0) + ' u');
        lStat.set(String(r.late));
        tStat.set(fr(r.span, 1) + ' ms');
        if (best === null) { var keep = policy; policy = 'eas'; best = place().energy; policy = keep; }
        var msg = {
          eas: 'EAS : tout ce qu’un cœur LITTLE peut finir à temps y reste, même l’interface. Seul le jeu, trop lourd, monte sur un cœur big. Rien n’est en retard et l’énergie reste minimale.',
          big: 'Tout sur big : tout finit vite, mais la batterie paie pour la musique et le podomètre, qui n’en avaient pas besoin.',
          little: 'Tout sur LITTLE : très économe, mais le jeu rate son échéance et l’image saccade.'
        }[policy];
        if (policy === 'you') {
          if (r.late) msg = 'Votre placement : ' + r.late + ' travail urgent en retard. Un thread urgent et lourd sur un cœur LITTLE ne tient pas l’échéance.';
          else if (r.energy <= best) msg = 'Votre placement : aucun retard et ' + fr(r.energy, 0) + ' u d’énergie, aussi bien qu’EAS. Vous raisonnez comme l’ordonnanceur d’un téléphone.';
          else msg = 'Votre placement : aucun retard, mais ' + fr(r.energy, 0) + ' u contre ' + fr(best, 0) + ' u pour EAS. Quel thread léger pourrait redescendre sur un cœur LITTLE ?';
        }
        verdict.textContent = msg;
        verdict.className = 'sim-verdict ' + (r.late ? 'bad' : 'ok');
        if (policy === 'you' && !r.late && r.energy <= best) burst(verdict);
      });
    }
    verdict.style.position = 'relative';
    predict(body, {
      q: 'Le jeu 3D doit afficher une image avant l’échéance. Sur quel type de cœur le placer ?',
      choices: ['Un cœur LITTLE, pour économiser', 'Un cœur big', 'Peu importe'],
      answer: 1,
      why: 'Sur un cœur LITTLE, trois fois plus lent, ce calcul lourd dépasse l’échéance. Les petites tâches, elles, restent sur les LITTLE.',
      onAnswer: function () { policy = 'eas'; setPressed(pc, cE); go(); }
    });
    go();
  }

  /* ======================================================================
     S02 - Periodic scheduling simulator (RM / EDF)
     ====================================================================== */
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function lcm(a, b) { return a / gcd(a, b) * b; }

  function schedule(tasks, algo, horizon) {
    var jobs = [], timeline = [], misses = [], trace = [];
    for (var t = 0; t < horizon; t++) {
      // deadline check
      jobs = jobs.filter(function (j) {
        if (j.dl <= t && j.rem > 0) { misses.push({ task: j.task, t: j.dl }); return false; }
        return j.rem > 0;
      });
      tasks.forEach(function (tk, i) { if (t % tk.P === 0) jobs.push({ task: i, rem: tk.C, dl: t + tk.P, rel: t }); });
      var ready = jobs.filter(function (j) { return j.rem > 0; });
      ready.sort(function (a, b) {
        if (algo === 'rm') return tasks[a.task].P - tasks[b.task].P || a.task - b.task;
        return a.dl - b.dl || a.task - b.task;
      });
      var run = ready[0];
      trace.push({ ready: ready.map(function (j) { return { task: j.task, dl: j.dl, rem: j.rem }; }), run: run ? run.task : -1 });
      if (run) { run.rem -= 1; timeline.push(run.task); } else timeline.push(-1);
    }
    jobs.forEach(function (j) { if (j.dl <= horizon && j.rem > 0) misses.push({ task: j.task, t: j.dl }); });
    return { timeline: timeline, misses: misses, trace: trace };
  }
  function responseTimes(tasks) {
    var order = tasks.map(function (t, i) { return i; }).sort(function (a, b) { return tasks[a].P - tasks[b].P || a - b; });
    var res = {};
    order.forEach(function (i, k) {
      var R = tasks[i].C, prev = -1, guard = 0;
      while (R !== prev && R <= tasks[i].P && guard < 100) {
        prev = R;
        R = tasks[i].C;
        for (var h = 0; h < k; h++) { var j = order[h]; R += Math.ceil(prev / tasks[j].P) * tasks[j].C; }
        guard++;
      }
      res[i] = R;
    });
    return res;
  }

  function simSched(root) {
    var body = frame(root, 'Simulateur d’ordonnancement : Rate Monotonic contre EDF',
      'Chaque tâche périodique demande C unités de calcul toutes les P unités de temps, avec une échéance égale à sa période. Les flèches vers le haut marquent les réveils ; une croix marque une échéance manquée. Changez les valeurs et comparez les deux algorithmes.');
    var COLORS = ['var(--t1)', 'var(--t2)', 'var(--t3)', 'var(--t4)'];
    var PRESETS = {
      cours: { n: 'Exemple ordonnançable', t: [{ C: 1, P: 4 }, { C: 2, P: 6 }, { C: 3, P: 12 }] },
      td: { n: 'Exercice de TD (U = 0,83)', t: [{ C: 2, P: 5 }, { C: 3, P: 7 }] },
      edf: { n: 'RM échoue, EDF réussit', t: [{ C: 2, P: 5 }, { C: 4, P: 7 }] },
      over: { n: 'Surcharge (U > 1)', t: [{ C: 3, P: 5 }, { C: 3, P: 6 }] }
    };
    var tasks = JSON.parse(JSON.stringify(PRESETS.cours.t)), algo = 'rm', run = new Runner();
    var tableBox = el('div');
    var svgBox = el('div', { style: 'overflow-x:auto' });
    var traceBox = el('div', { class: 'sim-trace', 'aria-live': 'polite', text: 'Cliquez sur une colonne du diagramme pour savoir pourquoi l’ordonnanceur a choisi cette tâche à cet instant.' });
    var last = null, stepT = 0;
    function why(t) {
      if (!last || !last.r.trace[t]) return;
      var tr = last.r.trace[t];
      clear(traceBox);
      var head = el('b', { text: 't = ' + t + ' : ' });
      if (!tr.ready.length) { append(traceBox, [head, 'aucune tâche prête, le processeur est libre (tâche idle).']); return; }
      var list = tr.ready.map(function (j) { return 'T' + (j.task + 1) + ' (' + (algo === 'rm' ? 'période ' + tasks[j.task].P : 'échéance ' + j.dl) + ', reste ' + j.rem + ')'; }).join(', ');
      var w = tr.run;
      var reason = algo === 'rm' ? 'plus courte période, donc priorité fixe la plus haute' : 'échéance la plus proche';
      append(traceBox, [head, 'prêtes : ' + list + '. ', el('b', { text: (algo === 'rm' ? 'RM' : 'EDF') + ' élit T' + (w + 1) }), ' : ' + reason + '.' + (tr.ready.length > 1 ? ' Les autres attendent.' : '')]);
      if (last.sel) last.sel.setAttribute('class', 'col-hit');
      last.sel = last.hits[t]; if (last.sel) last.sel.setAttribute('class', 'col-hit col-sel');
    }
    function reveal(t) {
      last.cells.concat(last.missNodes).forEach(function (g) { if (+g.dataset.t <= t) g.setAttribute('opacity', 1); });
      last.now.setAttribute('transform', 'translate(' + (t + 1) * last.cw + ',0)');
      why(t);
    }
    function stepOnce() {
      run.start();
      if (!last || last.mode !== 'step' || stepT >= last.horizon) { draw('step'); stepT = 0; }
      reveal(stepT); stepT += 1;
    }
    var uStat = stat('utilisation U'), bStat = stat('borne de Liu et Layland'), mStat = stat('échéances manquées');
    var verdict = el('div', { class: 'sim-panel', 'aria-live': 'polite', style: 'margin-top:.8rem' });
    var cRM = chip('Rate Monotonic (RM)', true, function () { algo = 'rm'; setPressed(ac, cRM); draw(true); });
    var cEDF = chip('EDF', false, function () { algo = 'edf'; setPressed(ac, cEDF); draw(true); });
    var ac = [cRM, cEDF];
    var presetChips = Object.keys(PRESETS).map(function (k) {
      return chip(PRESETS[k].n, k === 'cours', function (e) { tasks = JSON.parse(JSON.stringify(PRESETS[k].t)); setPressed(presetChips, e.currentTarget); drawTable(); draw(true); });
    });
    append(body, [
      el('div', { class: 'sim-controls' }, [el('span', { class: 'sim-label', text: 'Scénario :' })].concat(presetChips)),
      el('div', { class: 'sim-controls' }, [el('span', { class: 'sim-label', text: 'Algorithme :' }), cRM, cEDF, el('span', { class: 'sim-sep' }),
        btn('Animer', function () { draw(true); }, 'primary'), btn('Pas à pas', function () { stepOnce(); }), btn('Résultat immédiat', function () { draw(false); })]),
      el('div', { class: 'sim-grid2' }, [el('div', {}, [svgBox, traceBox]), el('div', {}, [tableBox, el('div', { class: 'sim-stats' }, [uStat.node, bStat.node, mStat.node])])]),
      verdict
    ]);

    function drawTable() {
      clear(tableBox);
      var tb = el('tbody');
      tasks.forEach(function (t, i) {
        function input(key) {
          return el('input', { type: 'number', min: 1, max: key === 'P' ? 20 : 19, value: t[key], 'aria-label': key + ' de T' + (i + 1),
            onchange: function (e) {
              var v = Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1));
              t[key] = v; if (t.C > t.P) t.C = t.P; drawTable(); draw(false);
            } });
        }
        append(tb, el('tr', {}, [
          el('td', {}, [el('span', { class: 'sim-sw', style: 'background:' + COLORS[i] }), 'T' + (i + 1)]),
          el('td', {}, input('C')), el('td', {}, input('P')),
          el('td', { text: fr(t.C / t.P) }),
          el('td', {}, tasks.length > 1 ? el('button', { type: 'button', class: 'sim-btn', 'aria-label': 'Retirer T' + (i + 1), text: 'Retirer', onclick: function () { tasks.splice(i, 1); drawTable(); draw(false); } }) : null)
        ]));
      });
      append(tableBox, el('table', { class: 'sim-table' }, [
        el('thead', {}, el('tr', {}, [el('th', { text: 'Tâche' }), el('th', { text: 'C' }), el('th', { text: 'P' }), el('th', { text: 'C/P' }), el('th', { text: '' })])), tb]));
      if (tasks.length < 4) append(tableBox, el('div', { style: 'margin-top:.5rem' }, btn('Ajouter une tâche', function () { tasks.push({ C: 1, P: 8 }); drawTable(); draw(false); })));
    }

    function draw(animate) {
      var id = run.start();
      var H = tasks.reduce(function (a, t) { return lcm(a, t.P); }, 1);
      var horizon = Math.min(H, 40);
      var r = schedule(tasks, algo, horizon);
      var U = tasks.reduce(function (a, t) { return a + t.C / t.P; }, 0);
      var n = tasks.length, bound = n * (Math.pow(2, 1 / n) - 1);
      uStat.set(fr(U, 3)); bStat.set(fr(bound, 3)); mStat.set(String(r.misses.length));

      var x0 = 40, cw = Math.max(14, Math.min(30, 640 / horizon)), rowH = 34, top = 18;
      var W = x0 + horizon * cw + 16, Hh = top + n * rowH + 30;
      var svg = sv('svg', { class: 'sim-gantt', viewBox: '0 0 ' + W + ' ' + Hh, style: 'min-width:' + Math.min(W, 900) + 'px; max-width:' + Math.round(W * 1.3) + 'px', role: 'img', 'aria-labelledby': 'sim-sched-t' },
        [sv('title', { id: 'sim-sched-t', text: 'Diagramme de Gantt de l’ordonnancement ' + (algo === 'rm' ? 'RM' : 'EDF') })]);
      tasks.forEach(function (t, i) {
        var y = top + i * rowH;
        svg.appendChild(sv('text', { x: 4, y: y + 20, text: 'T' + (i + 1) }));
        svg.appendChild(sv('line', { x1: x0, x2: x0 + horizon * cw, y1: y + rowH - 4, y2: y + rowH - 4, class: 'axis' }));
        for (var k = 0; k * t.P < horizon; k++) {
          var x = x0 + k * t.P * cw;
          svg.appendChild(sv('path', { d: 'M' + x + ' ' + (y + rowH - 4) + ' L' + x + ' ' + (y + 2) + ' M' + (x - 4) + ' ' + (y + 7) + ' L' + x + ' ' + (y + 2) + ' L' + (x + 4) + ' ' + (y + 7), stroke: 'var(--sim-text)', fill: 'none', 'stroke-width': 1.3 }));
        }
      });
      for (var tt = 0; tt <= horizon; tt += (horizon > 24 ? 5 : 1)) {
        svg.appendChild(sv('text', { x: x0 + tt * cw - 3, y: top + n * rowH + 14, class: 'tick', text: String(tt) }));
      }
      var cells = [];
      r.timeline.forEach(function (ti, t) {
        if (ti < 0) return;
        var y = top + ti * rowH + 8;
        var g = sv('g', { class: 'cell', opacity: (animate && !REDUCED) || animate === 'step' ? 0 : 1 }, [
          sv('rect', { x: x0 + t * cw + 1, y: y, width: cw - 2, height: rowH - 14, rx: 3, fill: COLORS[ti] }),
          cw >= 20 ? sv('text', { x: x0 + t * cw + cw / 2 - 4, y: y + 14, fill: '#fff', text: String(ti + 1) }) : null
        ]);
        g.dataset.t = t;
        svg.appendChild(g); cells.push(g);
      });
      var missNodes = r.misses.filter(function (m) { return m.t <= horizon; }).map(function (m) {
        var x = x0 + m.t * cw, y = top + m.task * rowH + 14;
        var g = sv('g', { opacity: animate && !REDUCED ? 0 : 1 }, [
          sv('path', { d: 'M' + (x - 6) + ' ' + (y - 6) + ' L' + (x + 6) + ' ' + (y + 6) + ' M' + (x + 6) + ' ' + (y - 6) + ' L' + (x - 6) + ' ' + (y + 6), stroke: 'var(--bad)', 'stroke-width': 3 }),
          sv('text', { x: x + 7, y: y - 4, fill: 'var(--bad)', text: 'manquée' })
        ]);
        g.dataset.t = m.t;
        svg.appendChild(g);
        return g;
      });
      var hits = [];
      for (var hc = 0; hc < horizon; hc++) {
        (function (c) {
          var h = sv('rect', { x: x0 + c * cw, y: top - 4, width: cw, height: n * rowH + 4, class: 'col-hit', onclick: function () { why(c); } });
          svg.insertBefore(h, svg.childNodes[1]); hits.push(h);
        })(hc);
      }
      var now = sv('line', { x1: x0, x2: x0, y1: top - 4, y2: top + n * rowH, class: 'now' });
      svg.appendChild(now);
      clear(svgBox); svgBox.appendChild(svg);
      last = { r: r, cells: cells, missNodes: missNodes, now: now, cw: cw, horizon: horizon, hits: hits, mode: animate, sel: null };

      var rt = responseTimes(tasks);
      var lines = [];
      if (algo === 'rm') {
        lines.push(U <= bound ? 'U = ' + fr(U, 3) + ' ≤ ' + fr(bound, 3) + ' : le test de Liu et Layland suffit, RM respecte toutes les échéances.'
          : 'U = ' + fr(U, 3) + ' > ' + fr(bound, 3) + ' : le test de Liu et Layland ne conclut pas. Il faut le test exact des temps de réponse.');
        lines.push('Temps de réponse (pire cas) : ' + tasks.map(function (t, i) { return 'R' + (i + 1) + (rt[i] > t.P ? ' > ' + t.P + ' (échéance dépassée)' : ' = ' + rt[i] + ' ≤ ' + t.P); }).join(' ; ') + '.');
      } else {
        lines.push(U <= 1 ? 'U = ' + fr(U, 3) + ' ≤ 1 : EDF respecte toutes les échéances (condition nécessaire et suffisante).' : 'U = ' + fr(U, 3) + ' > 1 : aucun algorithme ne peut tout respecter sur un seul cœur.');
      }
      if (H > 40) lines.push('Hyperpériode ' + H + ' : seules les 40 premières unités sont affichées.');
      verdict.innerHTML = '';
      append(verdict, [el('p', { class: 'sim-verdict ' + (r.misses.length ? 'bad' : 'ok'), text: r.misses.length ? r.misses.length + ' échéance(s) manquée(s) sur ' + horizon + ' unités.' : 'Aucune échéance manquée sur ' + horizon + ' unités.' })]
        .concat(lines.map(function (l) { return el('p', { class: 'sim-label', style: 'margin:.25rem 0 0', text: l }); })));

      if (animate === 'step') { cells.concat(missNodes).forEach(function (g) { g.setAttribute('opacity', 0); }); return; }
      if (!animate || REDUCED) { now.setAttribute('transform', 'translate(' + horizon * cw + ',0)'); return; }
      var t = 0;
      (function tick() {
        if (!run.alive(id)) return;
        reveal(t);
        t += 1;
        if (t < horizon) setTimeout(tick, 260);
        else missNodes.forEach(function (g) { g.setAttribute('opacity', 1); });
      })();
    }
    predict(body, {
      q: 'T1 (C = 2, P = 5) et T2 (C = 4, P = 7) : U = 0,97. Rate Monotonic respecte-t-il toutes les échéances ?',
      choices: ['Oui, car U ≤ 1', 'Non, T2 en rate une', 'On ne peut pas le savoir'],
      answer: 1,
      why: 'U ≤ 1 suffit pour EDF, pas pour RM, dont la borne vaut 0,828 pour deux tâches. Ici T2 rate son échéance à t = 7, alors qu’EDF les respecte toutes.',
      onAnswer: function () { tasks = JSON.parse(JSON.stringify(PRESETS.edf.t)); setPressed(presetChips, presetChips[2]); algo = 'rm'; setPressed(ac, cRM); drawTable(); draw(true); }
    });
    drawTable(); draw(true);
  }

  /* ======================================================================
     S02 - Priority inversion
     ====================================================================== */
  function invert(pi) {
    var T = [
      { n: 'H', prio: 3, arr: 2, prog: [['cpu', 1], ['cs', 1], ['cpu', 1]] },
      { n: 'M', prio: 2, arr: 3, prog: [['cpu', 6]] },
      { n: 'B', prio: 1, arr: 0, prog: [['cpu', 1], ['cs', 3], ['cpu', 1]] }
    ];
    T.forEach(function (t) { t.seg = 0; t.left = t.prog[0][1]; t.done = -1; });
    var owner = -1, rows = T.map(function () { return []; }), boosted = [], releases = [];
    for (var time = 0; time < 30; time++) {
      var waiting = [];
      T.forEach(function (t, i) {
        if (t.done >= 0 || time < t.arr) return;
        if (t.prog[t.seg][0] === 'cs' && owner !== i && owner !== -1) waiting.push(i);
      });
      function eff(i) {
        var p = T[i].prio;
        if (pi && owner === i) waiting.forEach(function (w) { p = Math.max(p, T[w].prio); });
        return p;
      }
      var ready = T.map(function (t, i) { return i; }).filter(function (i) { var t = T[i]; return t.done < 0 && time >= t.arr && waiting.indexOf(i) < 0; });
      ready.sort(function (a, b) { return eff(b) - eff(a); });
      var r = ready.length ? ready[0] : -1;
      boosted.push(r >= 0 && eff(r) > T[r].prio);
      T.forEach(function (t, i) {
        var s;
        if (time < t.arr) s = 'absent';
        else if (t.done >= 0) s = 'fini';
        else if (i === r) s = t.prog[t.seg][0] === 'cs' ? 'cs' : 'run';
        else if (waiting.indexOf(i) >= 0) s = 'bloqué';
        else s = 'prêt';
        rows[i].push(s);
      });
      if (r >= 0) {
        var t = T[r];
        if (t.prog[t.seg][0] === 'cs') owner = r;
        t.left -= 1;
        if (t.left === 0) {
          if (t.prog[t.seg][0] === 'cs') { owner = -1; releases.push({ t: time + 1, who: r }); }
          t.seg += 1;
          if (t.seg >= t.prog.length) t.done = time + 1; else t.left = t.prog[t.seg][1];
        }
      }
      if (T.every(function (x) { return x.done >= 0; })) break;
    }
    return { T: T, rows: rows, boosted: boosted, len: rows[0].length, story: story(T, rows, boosted, releases) };
  }

  function story(T, rows, boosted, releases) {
    var ev = [], seen = {};
    releases.forEach(function (rl) {
      ev.push({ t: rl.t, text: T[rl.who].n + ' sort de sa section critique et libère le verrou' + (rl.who === 2 ? ' : H, débloqué, le prend aussitôt.' : '.'), cls: '' });
    });
    function once(key, t, text, cls) { if (seen[key]) return; seen[key] = 1; ev.push({ t: t, text: text, cls: cls || '' }); }
    var len = rows[0].length;
    for (var t = 0; t < len; t++) {
      T.forEach(function (tk, i) {
        var s = rows[i][t], prev = t ? rows[i][t - 1] : 'absent';
        if (s !== 'absent' && prev === 'absent') once('arr' + i, t, tk.n + ' se réveille' + (s === 'prêt' ? ' mais doit attendre le processeur.' : ' et prend le processeur.'));
        if (s === 'cs' && prev !== 'cs' && !seen['cs' + i]) once('cs' + i, t, tk.n + ' prend le verrou et entre en section critique.');
        if (s === 'bloqué' && prev !== 'bloqué') once('bl' + i, t, tk.n + ' veut le verrou, tenu par B : ' + tk.n + ' se bloque.');
        if (s === 'fini' && prev !== 'fini') once('end' + i, t, tk.n + ' a terminé' + (i === 0 ? ' : temps de réponse ' + (t - tk.arr) + ' unités.' : '.'), i === 0 ? 'good' : '');
      });
      if (rows[1][t] === 'run' && rows[0][t] === 'bloqué') once('inv', t, 'M, moins prioritaire que H, prend le processeur à B. H attend donc M : c’est l’inversion de priorité.', 'key');
      if (boosted[t]) once('boost', t, 'B hérite de la priorité de H : M ne peut plus le préempter.', 'good');
    }
    T.forEach(function (tk, i) { if (tk.done === len) once('end' + i, len, tk.n + ' a terminé' + (i === 0 ? ' : temps de réponse ' + (len - tk.arr) + ' unités.' : '.'), i === 0 ? 'good' : ''); });
    ev.sort(function (a, b) { return a.t - b.t; });
    return ev;
  }

  function simInversion(root) {
    var body = frame(root, 'L’inversion de priorité, et comment l’héritage la corrige',
      'H (haute priorité) et B (basse) partagent un verrou. M (moyenne) n’en a pas besoin mais calcule longtemps. C’est le scénario qui a bloqué la sonde Mars Pathfinder en 1997, corrigé à distance en activant l’héritage de priorité.');
    var pi = false, run = new Runner();
    var svgBox = el('div', { style: 'overflow-x:auto' });
    var rStat = stat('temps de réponse de H'), verdict = el('p', { class: 'sim-verdict', 'aria-live': 'polite' });
    var narr = el('ol', { class: 'sim-narr', 'aria-live': 'polite' });
    var toggle = el('input', { type: 'checkbox', onchange: function (e) { pi = e.target.checked; draw(); } });
    var STYLE = {
      run: { fill: 'var(--t1)', label: 'calcul' }, cs: { fill: 'var(--t2)', label: 'section critique (verrou pris)' },
      'bloqué': { fill: 'var(--bad)', label: 'bloqué sur le verrou' }, 'prêt': { fill: 'transparent', label: 'prêt, en attente du processeur' }
    };
    append(body, [
      el('div', { class: 'sim-controls' }, [el('label', { class: 'sim-toggle' }, [toggle, 'Héritage de priorité (PTHREAD_PRIO_INHERIT)']), el('span', { class: 'sim-sep' }), btn('Rejouer', function () { draw(); }, 'primary')]),
      svgBox,
      el('div', { class: 'sim-legend' }, Object.keys(STYLE).map(function (k) {
        return el('span', {}, [el('span', { class: 'sim-sw', style: 'background:' + STYLE[k].fill + ';border:1px ' + (k === 'prêt' ? 'dashed' : 'solid') + ' var(--sim-muted)' }), STYLE[k].label]);
      })),
      narr,
      el('div', { class: 'sim-stats' }, [rStat.node]), verdict
    ]);
    function draw() {
      var id = run.start();
      var r = invert(pi);
      var x0 = 30, cw = 30, rowH = 40, top = 26;
      var W = x0 + r.len * cw + 10;
      var svg = sv('svg', { class: 'sim-gantt', viewBox: '0 0 ' + W + ' ' + (top + 3 * rowH + 26), style: 'min-width:520px; max-width:' + Math.round(W * 1.5) + 'px', role: 'img', 'aria-labelledby': 'sim-inv-t' },
        [sv('title', { id: 'sim-inv-t', text: 'Chronogramme des tâches H, M et B ' + (pi ? 'avec' : 'sans') + ' héritage de priorité' })]);
      r.T.forEach(function (t, i) {
        svg.appendChild(sv('text', { x: 6, y: top + i * rowH + 24, text: t.n }));
        svg.appendChild(sv('line', { x1: x0, x2: x0 + r.len * cw, y1: top + i * rowH + rowH - 4, y2: top + i * rowH + rowH - 4, class: 'axis' }));
        var ax = x0 + t.arr * cw;
        svg.appendChild(sv('path', { d: 'M' + ax + ' ' + (top + i * rowH + rowH - 4) + ' L' + ax + ' ' + (top + i * rowH + 2), stroke: 'var(--sim-text)', 'stroke-width': 1.3 }));
      });
      for (var k = 0; k <= r.len; k += 2) svg.appendChild(sv('text', { x: x0 + k * cw - 3, y: top + 3 * rowH + 16, class: 'tick', text: String(k) }));
      var groups = [];
      for (var t = 0; t < r.len; t++) {
        var g = sv('g', { opacity: REDUCED ? 1 : 0 });
        r.rows.forEach(function (row, i) {
          var s = row[t];
          if (!STYLE[s]) return;
          var y = top + i * rowH + 8;
          g.appendChild(sv('rect', { x: x0 + t * cw + 1, y: y, width: cw - 2, height: rowH - 16, rx: 4, fill: STYLE[s].fill, stroke: s === 'prêt' ? 'var(--sim-muted)' : 'none', 'stroke-dasharray': s === 'prêt' ? '3 3' : null }));
          if (s === 'cs') g.appendChild(sv('text', { x: x0 + t * cw + 6, y: y + 16, fill: '#fff', text: 'V' }));
          if (s === 'bloqué') g.appendChild(sv('text', { x: x0 + t * cw + 4, y: y + 16, fill: '#fff', text: 'att' }));
          if (i === 2 && r.boosted[t] && (s === 'cs' || s === 'run')) g.appendChild(sv('text', { x: x0 + t * cw + 2, y: y - 2, fill: 'var(--t2)', text: 'prio H' }));
        });
        svg.appendChild(g); groups.push(g);
      }
      clear(svgBox); svgBox.appendChild(svg);
      clear(narr);
      var H = r.T[0], resp = H.done - H.arr;
      rStat.set(resp + ' unités');
      verdict.textContent = '';
      (function reveal(t) {
        if (!run.alive(id)) return;
        if (t < groups.length) {
          groups[t].setAttribute('opacity', 1);
          r.story.filter(function (e) { return e.t === t; }).forEach(function (e) {
            append(narr, el('li', { class: e.cls }, [el('b', { text: 't = ' + e.t + ' : ' }), e.text]));
          });
          setTimeout(function () { reveal(t + 1); }, REDUCED ? 0 : 650);
          return;
        }
        r.story.filter(function (e) { return e.t >= groups.length; }).forEach(function (e) {
          append(narr, el('li', { class: e.cls }, [el('b', { text: 't = ' + e.t + ' : ' }), e.text]));
        });
        verdict.textContent = pi
          ? 'Avec héritage : dès que H attend le verrou, B hérite de la priorité de H. M ne peut plus doubler B, qui libère vite le verrou. H répond en ' + resp + ' unités.'
          : 'Sans héritage : H attend le verrou de B, mais M, moins prioritaire que H, prend le processeur à B. H attend donc la fin de M : ' + resp + ' unités, alors qu’il ne calcule que 3 unités.';
        verdict.className = 'sim-verdict ' + (pi ? 'ok' : 'bad');
      })(0);
    }
    predict(body, {
      q: 'H ne calcule que 3 unités, mais attend un verrou tenu par B. Sans héritage, combien de temps H va-t-il attendre ?',
      choices: ['Juste la fin de la section critique de B', 'Aussi toute la durée de M, qui n’a rien à voir', 'Rien : H est prioritaire'],
      answer: 1,
      why: 'M préempte B pendant que B tient le verrou : H attend donc M sans le savoir.',
      onAnswer: function () { toggle.checked = false; pi = false; draw(); }
    });
    draw();
  }

  /* ======================================================================
     S02 - cyclictest latency histogram
     ====================================================================== */
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function simLatency(root) {
    var body = frame(root, 'cyclictest en direct : noyau standard contre PREEMPT_RT',
      'Chaque point est un réveil d’une tâche qui devrait s’exécuter exactement toutes les 1000 µs. Le retard mesuré est la latence. Les chiffres sont illustratifs : seule l’allure compte. Mesurez les vôtres à l’étape 2 de l’atelier.');
    var kern = 'std', load = false, run = new Runner();
    var BINS = [[0, 25], [25, 50], [50, 100], [100, 200], [200, 500], [500, 1000], [1000, 2000], [2000, Infinity]];
    var hist = el('div', { class: 'sim-hist' });
    var bars = BINS.map(function (b, i) {
      var fill = el('i'), cnt = el('span', { class: 'cnt', text: '0' });
      var lbl = b[1] === Infinity ? '≥ ' + b[0] + ' µs' : b[0] + '-' + b[1] + ' µs';
      var bar = el('div', { class: 'bar' + (b[0] >= 200 ? ' hot' : '') }, fill);
      append(hist, [el('span', { class: 'lbl', text: lbl }), bar, cnt]);
      return { fill: fill, cnt: cnt, n: 0 };
    });
    var out = el('div', { class: 'sim-console', style: 'height:auto; min-height:3.2em', 'aria-live': 'off' });
    var minS = stat('Min (µs)'), avgS = stat('Avg (µs)'), maxS = stat('Max (µs)');
    var verdict = el('p', { class: 'sim-verdict', 'aria-live': 'polite' });
    var k1 = chip('Noyau standard', true, function () { kern = 'std'; setPressed(kc, k1); go(); });
    var k2 = chip('Noyau PREEMPT_RT', false, function () { kern = 'rt'; setPressed(kc, k2); go(); });
    var kc = [k1, k2];
    var loadT = el('input', { type: 'checkbox', onchange: function (e) { load = e.target.checked; go(); } });
    append(body, [
      el('div', { class: 'sim-controls' }, [k1, k2, el('span', { class: 'sim-sep' }), el('label', { class: 'sim-toggle' }, [loadT, 'Charge hackbench en parallèle']), el('span', { class: 'sim-sep' }), btn('Relancer', function () { go(); }, 'primary')]),
      el('div', { class: 'sim-grid2' }, [hist, el('div', {}, [out, el('div', { class: 'sim-stats' }, [minS.node, avgS.node, maxS.node]), verdict])])
    ]);
    function sample(r) {
      var base = kern === 'rt' ? 14 : 12;
      var spread = load ? (kern === 'rt' ? 30 : 45) : 10;
      var v = base + Math.pow(r(), 2) * spread * 2;
      var tail = r();
      if (load && kern === 'std' && tail < 0.03) v += 150 + Math.pow(r(), 3) * 3200;
      else if (load && kern === 'rt' && tail < 0.02) v += 20 + r() * 60;
      else if (!load && tail < 0.01) v += r() * (kern === 'rt' ? 25 : 80);
      return Math.round(v);
    }
    function go() {
      var id = run.start();
      var r = rng(kern === 'rt' ? (load ? 7 : 3) : (load ? 11 : 5));
      bars.forEach(function (b) { b.n = 0; });
      var N = 3000, i = 0, min = Infinity, max = 0, sum = 0;
      verdict.textContent = '';
      (function batch() {
        if (!run.alive(id)) return;
        var step = REDUCED ? N : 60;
        for (var k = 0; k < step && i < N; k++, i++) {
          var v = sample(r);
          min = Math.min(min, v); max = Math.max(max, v); sum += v;
          for (var b = 0; b < BINS.length; b++) if (v >= BINS[b][0] && v < BINS[b][1]) { bars[b].n++; break; }
        }
        var peak = Math.max.apply(null, bars.map(function (b) { return b.n; }));
        bars.forEach(function (b) {
          var w = b.n ? Math.max(1.5, Math.log(1 + b.n) / Math.log(1 + peak) * 100) : 0;
          b.fill.style.width = w + '%'; b.cnt.textContent = String(b.n);
        });
        var avg = Math.round(sum / i);
        minS.set(String(min)); avgS.set(String(avg)); maxS.set(String(max));
        out.textContent = 'T: 0 ( 412) P:90 I:1000 C:' + String(i).padStart(6) + ' Min:' + String(min).padStart(5) + ' Act:' + String(v).padStart(5) + ' Avg:' + String(avg).padStart(5) + ' Max:' + String(max).padStart(6);
        if (i < N) setTimeout(batch, 40);
        else {
          var ok = max < 200;
          verdict.className = 'sim-verdict ' + (ok ? 'ok' : 'bad');
          verdict.textContent = kern === 'std' && load ? 'Sous charge, le noyau standard laisse passer de rares retards énormes : la moyenne reste correcte, mais le Max explose. Pour du temps réel, c’est le Max qui compte.'
            : kern === 'rt' && load ? 'Avec PREEMPT_RT, même sous charge, le pire cas reste borné. La moyenne n’est pas meilleure : PREEMPT_RT améliore la prévisibilité, pas la vitesse.'
            : 'Au repos, les deux noyaux se ressemblent. Cochez la charge pour voir la différence.';
        }
      })();
    }
    predict(body, {
      q: 'On passe du noyau standard à PREEMPT_RT, sous charge. Quelle mesure de cyclictest change le plus ?',
      choices: ['Min', 'Avg', 'Max'],
      answer: 2,
      why: 'PREEMPT_RT borne le pire cas ; la moyenne bouge à peine.',
      onAnswer: function () { load = true; loadT.checked = true; kern = 'std'; setPressed(kc, k1); go(); setTimeout(function () { kern = 'rt'; setPressed(kc, k2); go(); }, REDUCED ? 0 : 4200); }
    });
    go();
  }

  /* ======================================================================
     S03 - Virtual memory and page faults
     ====================================================================== */
  function simVmem(root) {
    var body = frame(root, 'Mémoire virtuelle : malloc ne donne pas de RAM, l’écriture, si',
      'Réservez de la mémoire, puis cliquez sur des pages virtuelles pour y écrire. Chaque première écriture provoque un défaut de page : la MMU arrête le programme, le noyau trouve une page physique libre, met à jour la table des pages, puis le programme reprend sans s’en rendre compte.');
    var NV = 16, NF = 8, KERNEL = 2;
    var vstate, map, frames, run = new Runner();
    var vbox = el('div', { class: 'sim-pages' }), fbox = el('div', { class: 'sim-pages' });
    var mmu = el('span', { class: 'chip', text: 'MMU' });
    var explain = el('div', { class: 'sim-panel sim-explain', 'aria-live': 'polite' });
    var vsz = stat('VSZ : mémoire réservée'), rss = stat('RSS : RAM réellement utilisée'), pf = stat('défauts de page');
    var faults = 0;
    append(body, [
      el('div', { class: 'sim-controls' }, [
        btn('malloc(8 pages)', function () { reserve(8); }, 'primary'),
        btn('Écrire dans toute la zone (memset)', function () { touchAll(); }),
        btn('free()', function () { release(); }),
        btn('Recommencer', function () { reset(); })
      ]),
      el('div', { class: 'sim-vm' }, [
        el('div', {}, [el('div', { class: 'sim-colhead', text: 'Espace virtuel du processus (16 pages)' }), vbox]),
        el('div', { class: 'sim-mmu' }, ['traduction', mmu, 'table des pages']),
        el('div', {}, [el('div', { class: 'sim-colhead', text: 'RAM physique (8 cadres)' }), fbox])
      ]),
      el('div', { class: 'sim-stats' }, [vsz.node, rss.node, pf.node]),
      explain
    ]);
    function say(h, p) { explain.innerHTML = ''; append(explain, [el('h5', { text: h }), el('p', { text: p })]); }
    function render() {
      clear(vbox); clear(fbox);
      vstate.forEach(function (s, i) {
        var label = s === 'free' ? '' : (s === 'reserved' ? 'p' + i : 'p' + i + ' > c' + map[i]);
        append(vbox, el('button', { type: 'button', class: 'sim-vpage ' + s, 'data-i': i, text: label || '-', 'aria-label': 'Page virtuelle ' + i + ' : ' + ({ free: 'non réservée', reserved: 'réservée, sans RAM', mapped: 'associée au cadre ' + map[i] }[s]),
          disabled: s === 'free' ? true : null, onclick: function () { touch(i); } }));
      });
      frames.forEach(function (f, i) {
        append(fbox, el('div', { class: 'sim-frame ' + (f === 'k' ? 'kernel' : (f >= 0 ? 'used' : '')), 'data-f': i, text: f === 'k' ? 'noyau' : (f >= 0 ? 'c' + i + ' < p' + f : 'c' + i + ' libre') }));
      });
      var nRes = vstate.filter(function (s) { return s !== 'free'; }).length;
      var nMap = vstate.filter(function (s) { return s === 'mapped'; }).length;
      vsz.set(nRes * 4 + ' Ko'); rss.set(nMap * 4 + ' Ko'); pf.set(String(faults));
    }
    function reset() {
      run.start();
      vstate = []; map = []; frames = []; faults = 0;
      for (var i = 0; i < NV; i++) { vstate.push('free'); map.push(-1); }
      for (var f = 0; f < NF; f++) frames.push(f < KERNEL ? 'k' : -1);
      render();
      say('Un processus vient de démarrer', 'Il a un grand espace d’adresses virtuelles, mais presque aucune page n’est encore réservée. Les deux premiers cadres de RAM sont occupés par le noyau. Une page fait 4 Kio.');
    }
    function reserve(n) {
      var c = 0;
      for (var i = 0; i < NV && c < n; i++) if (vstate[i] === 'free') { vstate[i] = 'reserved'; c++; }
      render();
      say(c ? 'malloc a réservé ' + c + ' pages' : 'Plus de place dans l’espace virtuel', c ? 'La VSZ augmente, mais la RSS ne bouge pas : aucune RAM n’a été donnée. Le noyau a seulement noté que ces adresses sont valides. Cliquez sur une page pour y écrire.' : 'Libérez d’abord avec free().');
    }
    function touch(i) {
      if (vstate[i] === 'mapped') { say('Page p' + i + ' déjà en RAM', 'La MMU traduit l’adresse directement grâce à la table des pages : pas de défaut, aucun travail pour le noyau.'); flashPage(i, false); return Promise.resolve(); }
      if (vstate[i] !== 'reserved') return Promise.resolve();
      var id = run.start();
      faults += 1;
      flashPage(i, true);
      mmu.classList.add('flash');
      say('Défaut de page sur p' + i, 'La MMU ne trouve pas de traduction : elle lève une exception. Le noyau prend la main et cherche un cadre de RAM libre.');
      return wait(700).then(function () {
        mmu.classList.remove('flash');
        if (!run.alive(id)) return;
        var f = frames.indexOf(-1);
        if (f < 0) {
          say('Plus de cadre libre', 'La RAM est pleine. Le noyau doit récupérer de la mémoire : vider des caches, compresser des pages dans zRAM, ou en dernier recours tuer un processus (OOM killer). C’est le sujet de la simulation suivante.');
          return;
        }
        frames[f] = i; vstate[i] = 'mapped'; map[i] = f;
        render();
        var node = fbox.querySelector('[data-f="' + f + '"]');
        if (node) { node.classList.add('sim-fault'); }
        say('Le noyau associe p' + i + ' au cadre c' + f, 'La table des pages est mise à jour, puis l’instruction qui avait échoué est relancée. Le programme ne voit rien, mais la RSS vient d’augmenter de 4 Ko.');
      });
    }
    function flashPage(i, bad) {
      var n = vbox.querySelector('[data-i="' + i + '"]');
      if (n && bad) { n.classList.remove('sim-fault'); void n.offsetWidth; n.classList.add('sim-fault'); }
    }
    function touchAll() {
      var list = [];
      vstate.forEach(function (s, i) { if (s === 'reserved') list.push(i); });
      var p = Promise.resolve();
      list.forEach(function (i) { p = p.then(function () { return touch(i).then(function () { return wait(250); }); }); });
    }
    function release() {
      run.start();
      vstate.forEach(function (s, i) {
        if (s === 'mapped') frames[map[i]] = -1;
        vstate[i] = 'free'; map[i] = -1;
      });
      render();
      say('free() a tout rendu', 'Les cadres de RAM redeviennent libres pour les autres processus, et les adresses virtuelles ne sont plus valides : y accéder provoquerait un Segmentation fault.');
    }
    predict(body, {
      q: 'Un programme appelle malloc pour 8 pages (32 Ko) mais n’écrit encore rien dedans. Combien de RAM physique utilise-t-il pour cette zone ?',
      choices: ['32 Ko', '0 Ko', '4 Ko'],
      answer: 1,
      why: 'malloc ne réserve que des adresses ; chaque page ne reçoit un cadre de RAM qu’au premier accès.',
      onAnswer: function () { reset(); reserve(8); }
    });
    reset();
  }

  /* ======================================================================
     S03 - Memory pressure: LMKD and zRAM
     ====================================================================== */
  function simPressure(root) {
    var body = frame(root, 'Pression mémoire sur un téléphone : LMKD et zRAM',
      'Ouvrez des applications comme sur un vrai téléphone de 3 Gio. L’application au premier plan a un oom_score_adj de 0, le lecteur de musique (perceptible) 200, les applications en arrière-plan 900 et plus. Quand la mémoire libre passe sous le seuil, LMKD tue l’application dont le score est le plus haut.');
    var TOTAL = 3072, SYSTEM = 900, THRESH = 300;
    var APPS = [
      { n: 'Appareil photo', m: 520 }, { n: 'Navigateur', m: 450 }, { n: 'Messagerie', m: 260 },
      { n: 'Cartes', m: 480 }, { n: 'Jeu', m: 820 }, { n: 'Réseau social', m: 400 }, { n: 'Musique', m: 180, svc: true }
    ];
    var running, zram = false, cpu = 0, kills = 0, lru = 0, opened = {}, lastVictim = '';
    var missionText = el('span', { text: '' });
    var mission = el('div', { class: 'sim-mission', 'aria-live': 'polite' }, [el('span', { class: 'tag', text: 'Mission' }), missionText]);
    function updMission(victim) {
      var n = Object.keys(opened).length;
      mission.classList.remove('win', 'lose');
      if (kills) {
        mission.classList.add('lose');
        missionText.textContent = 'Mission ratée : LMKD a tué ' + (victim || lastVictim || 'une application') + '. Éteignez et rallumez, et trouvez le réglage qui fait tenir les 7 applications en mémoire.';
      } else if (n === APPS.length) {
        mission.classList.add('win');
        missionText.textContent = 'Mission réussie : les 7 applications tiennent en mémoire sans aucun kill. ' + (zram ? 'Merci zRAM : les applications en cache prennent trois fois moins de place.' : '');
        burst(mission);
      } else {
        missionText.textContent = 'Ouvrez les 7 applications sans que LMKD n’en tue aucune. Ouvertes : ' + n + ' / ' + APPS.length + '.';
      }
    }
    var ram = el('div', { class: 'sim-ram', role: 'img', 'aria-label': 'Occupation de la RAM' });
    var appsBox = el('div', { class: 'sim-apps' });
    var logBox = el('div', { class: 'sim-console', style: 'height:150px', 'aria-live': 'polite' });
    var freeS = stat('mémoire libre'), killS = stat('applications tuées'), zS = stat('gain zRAM');
    var meterFill = el('i');
    var zT = el('input', { type: 'checkbox', onchange: function (e) { zram = e.target.checked; log(zram ? 'zRAM activé : les pages des applications en cache sont compressées (environ 3 pour 1).' : 'zRAM désactivé.', zram ? 'k' : 'd'); settle(); } });
    append(body, [
      mission,
      el('div', { class: 'sim-controls' }, [el('label', { class: 'sim-toggle' }, [zT, 'Activer zRAM (swap compressé en RAM)']), el('span', { class: 'sim-sep' }), btn('Éteindre et rallumer', function () { reset(); })]),
      el('div', { class: 'sim-label', text: 'Toucher une icône ouvre l’application au premier plan :' }), appsBox,
      ram,
      el('div', { class: 'sim-legend' }, [
        el('span', {}, [el('span', { class: 'sim-sw', style: 'background:#5f6368' }), 'système et noyau']),
        el('span', {}, [el('span', { class: 'sim-sw', style: 'background:var(--t1)' }), 'premier plan (adj 0)']),
        el('span', {}, [el('span', { class: 'sim-sw', style: 'background:var(--t2)' }), 'perceptible (adj 200)']),
        el('span', {}, [el('span', { class: 'sim-sw', style: 'background:#3c78d8' }), 'en cache, hachuré (adj 900+)']),
        el('span', {}, [el('span', { class: 'sim-sw', style: 'background:var(--t3)' }), 'compressé dans zRAM'])
      ]),
      el('div', { class: 'sim-grid2', style: 'margin-top:.8rem' }, [logBox, el('div', {}, [
        el('div', { class: 'sim-stats', style: 'margin-top:0' }, [freeS.node, killS.node, zS.node]),
        el('div', { style: 'margin-top:.8rem' }, [el('div', { class: 'sim-label', text: 'Coût processeur de la compression' }), el('div', { class: 'sim-meter' }, meterFill)])
      ])])
    ]);
    function log(t, c) { append(logBox, el('div', { class: c || '', text: t })); logBox.scrollTop = logBox.scrollHeight; }
    function adj(a) { return a.fg ? 0 : (a.svc ? 200 : 900 + a.age); }
    function size(a) { return zram && !a.fg && !a.svc ? Math.round(a.m / 3) : a.m; }
    function used() { return SYSTEM + running.reduce(function (s, a) { return s + size(a); }, 0); }
    function draw(dying) {
      clear(ram);
      function block(cls, mb, label, title) {
        var d = el('div', { class: cls, title: title || label, text: mb / TOTAL > 0.07 ? label : '' });
        d.style.flex = '0 0 ' + (mb / TOTAL * 100) + '%';
        ram.appendChild(d); return d;
      }
      block('sys', SYSTEM, 'système');
      running.slice().sort(function (a, b) { return adj(a) - adj(b); }).forEach(function (a) {
        var cls = a.fg ? 'fg' : (a.svc ? 'svc' : (zram ? 'zr' : 'cached'));
        var d = block(cls, size(a), a.n + ' (' + adj(a) + ')', a.n + ', oom_score_adj ' + adj(a) + ', ' + size(a) + ' Mo');
        if (dying === a) d.classList.add('dying');
      });
      var free = TOTAL - used();
      if (free > 0) block('free', free, 'libre ' + free + ' Mo');
      freeS.set(Math.max(0, free) + ' Mo');
      killS.set(String(kills));
      var gain = zram ? running.reduce(function (s, a) { return s + (a.m - size(a)); }, 0) : 0;
      zS.set(gain + ' Mo');
      cpu = zram ? Math.min(100, running.filter(function (a) { return !a.fg && !a.svc; }).length * 18) : 0;
      meterFill.style.width = cpu + '%';
      clear(appsBox);
      APPS.forEach(function (A) {
        var isRun = running.some(function (a) { return a.n === A.n; });
        append(appsBox, el('button', { type: 'button', class: 'sim-chip', 'aria-pressed': isRun ? 'true' : 'false', text: A.n + ' · ' + A.m + ' Mo', onclick: function () { open(A); } }));
      });
    }
    function open(A) {
      opened[A.n] = 1;
      var a = running.filter(function (x) { return x.n === A.n; })[0];
      running.forEach(function (x) { if (x.fg) { x.fg = false; x.age = lru++; } });
      if (a) { a.fg = true; log('Retour sur ' + A.n + ' : démarrage à chaud, l’application était encore en mémoire.', 'k'); }
      else {
        a = { n: A.n, m: A.m, svc: !!A.svc, fg: !A.svc, age: lru++ };
        if (A.svc) running.forEach(function (x) { if (x.age === lru - 2 && !x.svc) x.fg = true; });
        running.push(a);
        log('Démarrage à froid de ' + A.n + ' (+' + A.m + ' Mo).', '');
      }
      // ages: older cached apps get higher adj
      running.filter(function (x) { return !x.fg && !x.svc; }).sort(function (p, q) { return q.age - p.age; }).forEach(function (x, k) { x.age = k * 5; });
      settle();
    }
    function settle() {
      draw();
      var free = TOTAL - used();
      if (free >= THRESH) { updMission(); return; }
      var victims = running.filter(function (a) { return !a.fg; }).sort(function (a, b) { return adj(b) - adj(a); });
      if (!victims.length) { log('Plus rien à tuer : l’application au premier plan elle-même serait la prochaine victime.', 'e'); return; }
      var v = victims[0];
      log('Mémoire libre ' + Math.max(0, free) + ' Mo < seuil ' + THRESH + ' Mo : LMKD tue ' + v.n + ' (oom_score_adj ' + adj(v) + ').', 'e');
      draw(v);
      setTimeout(function () {
        running = running.filter(function (a) { return a !== v; });
        kills += 1;
        lastVictim = v.n;
        updMission(v.n);
        settle();
      }, REDUCED ? 0 : 600);
    }
    function reset() {
      running = []; kills = 0; lru = 0; opened = {}; lastVictim = ''; clear(logBox);
      log('Téléphone allumé : ' + TOTAL + ' Mo de RAM, dont ' + SYSTEM + ' Mo pour le système. Seuil de LMKD : ' + THRESH + ' Mo libres.', 'd');
      draw(); updMission();
    }
    predict(body, {
      q: 'La musique joue en fond, trois applications sont en cache, et vous lancez le jeu. La mémoire manque : qui LMKD tue-t-il en premier ?',
      choices: ['Le lecteur de musique', 'L’application en cache la plus ancienne', 'Le jeu, qui demande trop'],
      answer: 1,
      why: 'L’application en cache la plus ancienne a l’oom_score_adj le plus haut. La musique, perceptible (200), passe après toutes les applications en cache.',
      onAnswer: function () {
        reset();
        var seq = ['Musique', 'Navigateur', 'Messagerie', 'Cartes', 'Jeu'];
        var p = Promise.resolve();
        seq.forEach(function (n) { p = p.then(function () { open(APPS.filter(function (A) { return A.n === n; })[0]); return wait(700); }); });
      }
    });
    reset();
  }

  /* ======================================================================
     S04 - Journey of a system call to /dev/iam
     ====================================================================== */
  var HOPS = [
    { w: 'Application', c: 'echo bonjour > /dev/iam', side: 'u' },
    { w: 'libc', c: 'write(fd, "bonjour\\n", 8)', side: 'u' },
    { w: 'Appel système', c: 'svc #0 (x8 = __NR_write = 64)', side: 'b' },
    { w: 'Noyau : VFS', c: 'ksys_write() > vfs_write()', side: 'k' },
    { w: 'Pilote iam', c: 'iam_write(file, buf, len, ppos)', side: 'k' },
    { w: 'Copie sûre', c: 'copy_from_user(tampon, buf, len)', side: 'k' },
    { w: 'Retour', c: 'return 8;  /* octets écrits */', side: 'k' }
  ];

  function simSyscall(root) {
    var body = frame(root, 'Le trajet d’un appel système jusqu’à votre pilote',
      'Votre pilote de l’atelier enregistre une structure file_operations : c’est ainsi que le VFS sait quelle fonction appeler pour /dev/iam. La ligne rouge est la frontière entre le mode utilisateur (EL0) et le mode noyau (EL1) du processeur ARM.');
    var run = new Runner();
    var path = el('div', { class: 'sim-path' });
    var explain = el('div', { class: 'sim-panel sim-explain', 'aria-live': 'polite' });
    var nodes = [];
    HOPS.forEach(function (h, i) {
      if (h.side === 'b') append(path, el('div', { class: 'sim-boundary', text: 'FRONTIÈRE UTILISATEUR / NOYAU' }));
      var n = el('div', { class: 'sim-hop' }, [el('span', { class: 'where', text: h.w }), el('code', { text: h.c })]);
      nodes.push(n); path.appendChild(n);
    });
    var TEXT = {
      ok: [
        'Le shell ouvre /dev/iam puis écrit dedans. Pour lui, c’est un fichier comme un autre.',
        'La bibliothèque C place les arguments dans les registres x0, x1, x2 et le numéro de l’appel dans x8.',
        'L’instruction svc fait passer le processeur en mode noyau. C’est la seule porte d’entrée : un programme ne peut pas sauter directement dans le code du noyau.',
        'Le VFS retrouve le fichier à partir du descripteur fd, voit que c’est un périphérique caractère et appelle le .write enregistré par le pilote.',
        'Votre fonction iam_write reçoit un pointeur buf qui vient de l’espace utilisateur : le noyau ne doit jamais lui faire confiance.',
        'copy_from_user vérifie que l’adresse appartient bien au processus, puis copie les octets dans le tampon du noyau protégé par le mutex.',
        'La valeur rendue remonte jusqu’à write(), qui la renvoie au shell. Le processeur repasse en mode utilisateur.'
      ],
      bad: {
        5: 'Le pointeur reçu vise une adresse invalide (ou la mémoire du noyau). copy_from_user refuse la copie au lieu de provoquer un crash : le pilote renvoie -EFAULT.',
        6: 'write() renvoie -1 et errno vaut EFAULT (« Bad address »). Le noyau est intact. Un pilote qui aurait lu buf directement aurait pu planter tout le système.'
      }
    };
    function go(bad) {
      var id = run.start();
      nodes.forEach(function (n) { n.classList.remove('on', 'err'); });
      var p = Promise.resolve();
      HOPS.forEach(function (h, i) {
        p = p.then(function () {
          if (!run.alive(id)) return;
          nodes.forEach(function (n) { n.classList.remove('on'); });
          var isErr = bad && i >= 5;
          nodes[i].classList.add(isErr ? 'err' : 'on');
          if (bad && i === 6) nodes[i].querySelector('code').textContent = 'return -EFAULT;';
          else if (i === 6) nodes[i].querySelector('code').textContent = HOPS[6].c;
          explain.innerHTML = '';
          append(explain, [el('h5', { text: (i + 1) + '. ' + h.w }), el('p', { text: (isErr ? TEXT.bad[i] : TEXT.ok[i]) })]);
          return wait(1300);
        });
      });
    }
    append(body, [
      el('div', { class: 'sim-controls' }, [btn('Lancer write()', function () { go(false); }, 'primary'), btn('Avec une adresse invalide', function () { go(true); })]),
      el('div', { class: 'sim-grid2' }, [path, explain])
    ]);
    explain.innerHTML = '';
    append(explain, [el('h5', { text: 'Prêt' }), el('p', { text: 'Lancez l’appel pour le suivre couche par couche.' })]);
    predict(body, {
      q: 'Un programme passe à write() une adresse invalide. Que fait copy_from_user dans votre pilote ?',
      choices: ['Le noyau plante (kernel oops)', 'La copie échoue proprement : -EFAULT', 'Il copie des octets au hasard'],
      answer: 1,
      why: 'copy_from_user vérifie l’adresse et gère le défaut de page : le pilote renvoie -EFAULT, et le noyau reste intact.',
      onAnswer: function () { go(true); }
    });
  }

  /* ======================================================================
     S04 - Access control: DAC then SELinux
     ====================================================================== */
  function simAccess(root) {
    var body = frame(root, 'Contrôle d’accès : les droits Unix, puis SELinux',
      'Sur Android, une ouverture de fichier doit passer deux contrôles successifs. Le premier (DAC) regarde l’utilisateur et les droits rwx. Le second (MAC, SELinux) regarde le domaine du processus et le type du fichier, et root n’y échappe pas.');
    var SUBJ = [
      { n: 'Application (uid u0_a123)', uid: 'u0_a123', root: false, dom: 'untrusted_app' },
      { n: 'HAL caméra du fabricant', uid: 'cameraserver', root: false, dom: 'hal_camera_default', groups: ['camera'] },
      { n: 'Service système compromis, en root', uid: 'root', root: true, dom: 'vendor_service' },
      { n: 'root dans le domaine su (émulateur)', uid: 'root', root: true, dom: 'su', permissive: true }
    ];
    var OBJ = [
      { n: '/dev/video0 (caméra)', path: '/dev/video0', owner: 'system', group: 'camera', mode: 'crw-rw----', other: false, type: 'video_device' },
      { n: '/dev/iam (votre pilote)', path: '/dev/iam', owner: 'root', group: 'root', mode: 'crw-------', other: false, type: 'device' },
      { n: '/data/data/com.banque (données d’une autre app)', path: '/data/data/com.banque', owner: 'u0_a77', group: 'u0_a77', mode: 'drwx------', other: false, type: 'app_data_file' }
    ];
    var ALLOW = { 'hal_camera_default:video_device': true };
    var s = 0, o = 0, run = new Runner();
    var sChips = SUBJ.map(function (x, i) { return chip(x.n, i === 0, function (e) { s = i; setPressed(sChips, e.currentTarget); go(); }); });
    var oChips = OBJ.map(function (x, i) { return chip(x.n, i === 0, function (e) { o = i; setPressed(oChips, e.currentTarget); go(); }); });
    function gate(title) {
      var st = el('span', { class: 'st', text: '...' }), det = el('span', { class: 'sim-label', style: 'display:block;margin-top:.25rem' });
      var g = el('div', { class: 'sim-gate' }, [el('strong', { text: title }), st, det]);
      return { node: g, st: st, det: det };
    }
    var g1 = gate('1. DAC : droits Unix'), g2 = gate('2. SELinux'), g3 = gate('Résultat');
    var verdict = el('p', { class: 'sim-verdict', 'aria-live': 'polite' });
    append(body, [
      el('div', { class: 'sim-controls' }, [el('span', { class: 'sim-label', text: 'Processus :' })].concat(sChips)),
      el('div', { class: 'sim-controls' }, [el('span', { class: 'sim-label', text: 'Fichier ouvert :' })].concat(oChips)),
      el('div', { class: 'sim-gates' }, [g1.node, el('span', { class: 'sim-arrow', 'aria-hidden': 'true', text: '\u2192' }), g2.node, el('span', { class: 'sim-arrow', 'aria-hidden': 'true', text: '\u2192' }), g3.node]),
      verdict
    ]);
    function setG(g, state, label, det) {
      g.node.className = 'sim-gate' + (state ? ' ' + state : '');
      g.st.textContent = label; g.det.textContent = det || '';
    }
    function go() {
      var id = run.start();
      var S = SUBJ[s], O = OBJ[o];
      [g1, g2, g3].forEach(function (g) { setG(g, '', '...', ''); });
      verdict.textContent = '';
      var dacOk = S.root || S.uid === O.owner || (S.groups && S.groups.indexOf(O.group) >= 0) || O.other;
      var dacWhy = S.root ? 'root contourne les droits Unix' : (S.uid === O.owner ? 'propriétaire du fichier' : ((S.groups && S.groups.indexOf(O.group) >= 0) ? 'membre du groupe ' + O.group + ' (rw-)' : O.mode + ' ' + O.owner + ':' + O.group + ', ni propriétaire ni groupe'));
      var rule = S.dom + ':' + O.type;
      var macOk = !!ALLOW[rule] || !!S.permissive;
      var macWhy = ALLOW[rule] ? 'allow ' + S.dom + ' ' + O.type + ':chr_file { open read write };'
        : (S.permissive ? 'aucune règle, mais le domaine su est permissif : refus seulement journalisé' : 'aucune règle allow ' + S.dom + ' > ' + O.type + ' : refus');
      wait(400).then(function () {
        if (!run.alive(id)) return;
        setG(g1, dacOk ? 'pass' : 'deny', dacOk ? 'AUTORISÉ' : 'REFUSÉ', dacWhy);
        if (!dacOk) {
          setG(g2, 'skip', 'non évalué', 'le premier contrôle a déjà refusé');
          setG(g3, 'deny', 'EACCES', 'open() renvoie -1, Permission denied');
          verdict.className = 'sim-verdict bad';
          verdict.textContent = 'Refus dès les droits Unix : chaque application a son propre uid, ce qui suffit à l’isoler des fichiers des autres.';
          return;
        }
        return wait(700).then(function () {
          if (!run.alive(id)) return;
          setG(g2, macOk ? 'pass' : 'deny', macOk ? (S.permissive ? 'AUTORISÉ (permissif)' : 'AUTORISÉ') : 'REFUSÉ', macWhy);
          return wait(600).then(function () {
            if (!run.alive(id)) return;
            setG(g3, macOk ? 'pass' : 'deny', macOk ? 'fd = 3' : 'EACCES', macOk ? 'le fichier est ouvert' : 'avc: denied { open } scontext=u:r:' + S.dom + ':s0');
            verdict.className = 'sim-verdict ' + (macOk && !S.permissive ? 'ok' : 'bad');
            verdict.textContent = macOk
              ? (S.permissive ? 'Ouvert, mais seulement parce que le domaine su de l’émulateur est permissif. Sur un téléphone du commerce, ce domaine n’existe pas.' : 'Ouvert : le processus a les bons droits Unix et une règle SELinux l’autorise explicitement. Seule la HAL caméra peut parler au pilote caméra.')
              : 'Le DAC laisse passer root, mais SELinux refuse : un service compromis reste confiné dans son domaine. C’est tout l’intérêt d’un contrôle obligatoire.';
          });
        });
      });
    }
    predict(body, {
      q: 'Un service système compromis tourne en root. Peut-il ouvrir /dev/video0, le pilote de la caméra ?',
      choices: ['Oui : root peut tout faire', 'Non : SELinux le refuse', 'Seulement après un chmod'],
      answer: 1,
      why: 'root passe les droits Unix, mais pas la politique SELinux : seul le domaine de la HAL caméra a le droit d’ouvrir ce pilote.',
      onAnswer: function () { s = 2; o = 0; setPressed(sChips, sChips[2]); setPressed(oChips, oChips[0]); go(); }
    });
    go();
  }

  /* ---------- boot every simulation on the page ---------- */
  var BUILDERS = { boot: simBoot, stack: simStack, cores: simCores, sched: simSched, inversion: simInversion, latency: simLatency, vmem: simVmem, pressure: simPressure, syscall: simSyscall, access: simAccess };

  function init() {
    var nodes = document.querySelectorAll('.sim[data-sim]');
    Array.prototype.forEach.call(nodes, function (n) {
      var b = BUILDERS[n.getAttribute('data-sim')];
      if (!b || n.dataset.ready) return;
      n.dataset.ready = '1';
      // Build lazily when the panel becomes visible, so layout-based effects measure correctly.
      var panel = n.closest('.step-panel');
      if (!panel || panel.classList.contains('is-active')) { b(n); return; }
      var obs = new MutationObserver(function () {
        if (panel.classList.contains('is-active')) { obs.disconnect(); b(n); }
      });
      obs.observe(panel, { attributes: true, attributeFilter: ['class'] });
    });
    heroLog();
  }

  /* ---------- home page: phone that boots in a loop ---------- */
  function heroLog() {
    var box = document.getElementById('os-hero-log');
    if (!box) return;
    var L = [
      ['d', '[    0.000000] Booting Linux on physical CPU 0x0'],
      ['', '[    0.000000] Linux version 6.18.7 (iam1@labo9)'],
      ['', '[    0.011345] sched: EAS enabled, 4 LITTLE + 2 big'],
      ['w', '[    0.340112] PREEMPT_RT: full preemption'],
      ['', '[    0.512981] zram0: 512 MiB, lz4'],
      ['', '[    0.715320] EXT4-fs (vda): mounted'],
      ['', '[    0.731892] Run /sbin/init as init process'],
      ['k', 'init: starting service \'lmkd\''],
      ['k', 'init: starting service \'zygote\''],
      ['', 'SELinux: enforcing'],
      ['b', ''],
      ['b', '  Systèmes d\'exploitation'],
      ['b', '  mobiles - IAM1'],
      ['', ''],
      ['k', 'iam1 login: _']
    ];
    if (REDUCED) { L.forEach(function (l) { append(box, el('div', { class: l[0], text: l[1] })); }); return; }
    var i = 0;
    (function next() {
      if (i === 0) clear(box);
      append(box, el('div', { class: L[i][0], text: L[i][1] || '\u00a0' }));
      i = (i + 1) % L.length;
      setTimeout(next, i === 0 ? 3500 : 260);
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
