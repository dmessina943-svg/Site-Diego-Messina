// Ano do rodapé (atualiza sozinho, não precisa mexer)
document.getElementById('ano').textContent = new Date().getFullYear();

/* ------------------------------------------------------------------
   GALERIA DE TRABALHOS
   Os cards ficam no index.html (seção "Trabalhos"), agrupados por categoria. Aqui o script:
   0) coloca cada card na fileira certa (data-posicao);
   1) repete e duplica cada fileira para a rolagem nunca ter "buraco" (preenche a tela toda);
   2) toca sozinho os cards que têm data-video (só os visíveis);
   3) abre a imagem (ou o vídeo) ampliada quando você clica num card.
   Você NÃO precisa editar nada neste arquivo para adicionar trabalhos:
   basta editar os <figure class="card"> no index.html.
------------------------------------------------------------------- */

// Distribui os trabalhos (listados por categoria no index.html) nas 3 fileiras da galeria,
// de acordo com o data-posicao="fileira-ordem" de cada card.
(function distribuirTrabalhos() {
    const dados = document.getElementById('trabalhos-dados');
    const fileiras = Array.from(document.querySelectorAll('.faixa'));
    if (!dados || !fileiras.length) return;

    const cards = Array.from(dados.querySelectorAll('.card'));
    const posicao = card => {
        const m = (card.dataset.posicao || '').match(/^(\d+)-(\d+)$/);
        return m ? { fileira: +m[1], ordem: +m[2] } : null;
    };

    // primeiro os que têm posição definida, na ordem certa
    const comPosicao = cards.filter(c => posicao(c) && posicao(c).fileira <= fileiras.length)
        .sort((a, b) => posicao(a).fileira - posicao(b).fileira || posicao(a).ordem - posicao(b).ordem);
    comPosicao.forEach(c => fileiras[posicao(c).fileira - 1].appendChild(c));

    // depois os sem posição, sempre na fileira com menos cards
    cards.filter(c => !comPosicao.includes(c)).forEach(c => {
        const menor = fileiras.reduce((a, b) => (b.children.length < a.children.length ? b : a));
        menor.appendChild(c);
    });

    dados.remove();
})();

// Mosaico: monta cada fileira para a rolagem nunca ter "buraco".
// Repete os cards até o conjunto ser mais largo que a tela e depois duplica
// o conjunto (o CSS anda metade da fileira e recomeça sem ninguém notar).
const faixas = Array.from(document.querySelectorAll('.faixa'));
const originais = new Map(faixas.map(f => [f, Array.from(f.children).map(c => c.outerHTML).join('')]));

// Velocidade de cada fileira, em pixels por segundo (menor = mais devagar)
const VELOCIDADES = [28, 24, 32];

function montarFaixas() {
    faixas.forEach((faixa, i) => {
        const html = originais.get(faixa);

        // mede a largura de um conjunto de cards
        faixa.innerHTML = html;
        const larguraConjunto = faixa.offsetWidth;
        if (!larguraConjunto) return;

        // repete até o conjunto cobrir a tela inteira
        const repeticoes = Math.max(1, Math.ceil((window.innerWidth * 1.1) / larguraConjunto));
        const conjunto = html.repeat(repeticoes);
        faixa.innerHTML = conjunto + conjunto;

        // a segunda metade é só cópia visual
        const cards = Array.from(faixa.children);
        cards.slice(cards.length / 2).forEach(c => c.setAttribute('aria-hidden', 'true'));

        // mantém a velocidade constante, não importa o tamanho da tela
        const distancia = larguraConjunto * repeticoes;
        const velocidade = VELOCIDADES[i % VELOCIDADES.length];
        faixa.style.animationDuration = (distancia / velocidade) + 's';
    });
}

montarFaixas();

// Vídeos que tocam sozinhos nos cards (os que têm data-video no index.html).
//
// Para o site não travar (são MUITOS vídeos ao mesmo tempo), o script:
//  - só carrega o arquivo dos cards que estão perto da tela (e solta os que ficaram longe);
//  - só toca o que está visível (o resto fica pausado);
//  - se um vídeo falhar, tenta de novo 2 vezes e avisa no Console (F12) qual arquivo deu problema.
const reduzirMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function carregarVideo(video) {
    if (!video.getAttribute('src')) video.src = video.dataset.src;
}

function soltarVideo(video) {
    video.pause();
    if (video.getAttribute('src')) {
        video.removeAttribute('src');
        video.load();            // libera memória e o "decodificador" do navegador
    }
}

function tocarVideo(video) {
    carregarVideo(video);
    const promessa = video.play();
    if (promessa) {
        promessa.catch(() => {
            // às vezes o navegador ainda está ocupado: tenta de novo em 1 segundo
            setTimeout(() => { if (video.dataset.visivel === '1') video.play().catch(() => {}); }, 1000);
        });
    }
}

// Perto da tela (com folga): carrega. Longe: solta.
const observadorPerto = new IntersectionObserver(entradas => {
    entradas.forEach(({ target, isIntersecting }) => {
        if (isIntersecting) carregarVideo(target);
        else soltarVideo(target);
    });
}, { rootMargin: '400px 600px' });

// Visível na tela: toca. Fora: pausa.
const observadorVisivel = new IntersectionObserver(entradas => {
    entradas.forEach(({ target, isIntersecting }) => {
        target.dataset.visivel = isIntersecting ? '1' : '0';
        if (isIntersecting) tocarVideo(target);
        else target.pause();
    });
}, { threshold: 0.15 });

function prepararVideos() {
    observadorPerto.disconnect();
    observadorVisivel.disconnect();

    document.querySelectorAll('.card[data-video]').forEach(card => {
        const video = document.createElement('video');
        video.dataset.src = card.dataset.video;   // o arquivo só é carregado quando chegar perto da tela
        video.muted = true;          // sem som, senão o navegador bloqueia o autoplay
        video.loop = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.setAttribute('aria-hidden', 'true');

        video.addEventListener('error', () => {
            if (!video.getAttribute('src')) return;      // foi só a limpeza automática, não é erro
            const tentativas = Number(video.dataset.tentativas || 0);
            console.warn('Vídeo da galeria com problema:', video.dataset.src,
                         '(código ' + (video.error ? video.error.code : '?') + ')',
                         tentativas < 2 ? '- tentando de novo' : '- desisti, fica só o fundo colorido');
            if (tentativas < 2) {
                video.dataset.tentativas = tentativas + 1;
                setTimeout(() => {
                    video.removeAttribute('src');
                    video.src = video.dataset.src;
                    if (video.dataset.visivel === '1') video.play().catch(() => {});
                }, 1500);
            } else {
                video.remove();        // sem jeito: fica só o fundo colorido do card
            }
        });

        card.prepend(video);

        if (!reduzirMovimento) {
            observadorPerto.observe(video);
            observadorVisivel.observe(video);
        }
    });
}

prepararVideos();

// Refaz a conta se a largura da janela mudar (ex.: girar o celular)
let larguraAnterior = window.innerWidth;
let temporizador;
window.addEventListener('resize', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
        if (window.innerWidth !== larguraAnterior) {
            larguraAnterior = window.innerWidth;
            montarFaixas();
            prepararVideos();
        }
    }, 200);
});

// Lightbox (janela que abre ao clicar num card)
const lightbox = document.getElementById('lightbox');
const lbImagem = document.getElementById('lbImagem');
const lbTitulo = document.getElementById('lbTitulo');
const lbCat = document.getElementById('lbCat');

const lbLink = document.getElementById('lbLink');

// Pega o ID de um link de arquivo do Google Drive (retorna null se não for do Drive)
function idDoDrive(url) {
    const m = (url || '').match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([\w-]+)/);
    return m ? m[1] : null;
}

// Cria o player do Drive (iframe) para um arquivo do Drive
function criarIframeDrive(id, titulo) {
    const f = document.createElement('iframe');
    f.src = `https://drive.google.com/file/d/${id}/preview`;
    f.title = titulo || 'Vídeo';
    f.allow = 'autoplay; fullscreen';
    f.allowFullscreen = true;
    return f;
}

document.querySelector('.mosaico').addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (!card) return;

    // link do botão "Veja completo": data-link (YouTube etc.) ou, se não tiver, data-drive
    const link = card.dataset.link || card.dataset.drive || '';
    const linkValido = /^https?:\/\//i.test(link);
    const idDrive = idDoDrive(link);

    lbImagem.innerHTML = '';
    lbImagem.style.backgroundImage = 'none';

    if (card.dataset.completo) {
        // Vídeo COMPLETO hospedado no próprio site (videos/completos/...)
        const v = document.createElement('video');
        v.src = card.dataset.completo;
        v.controls = true;
        v.autoplay = true;
        v.playsInline = true;
        v.preload = 'auto';
        // Plano B se o arquivo completo ainda não existir: Drive (se tiver link) ou o trecho curto
        v.addEventListener('error', () => {
            if (idDrive) {
                lbImagem.innerHTML = '';
                lbImagem.appendChild(criarIframeDrive(idDrive, card.dataset.titulo));
            } else if (card.dataset.video && !v.src.endsWith(encodeURI(card.dataset.video))) {
                v.src = card.dataset.video;
                v.play().catch(() => {});
            }
        }, { once: true });
        lbImagem.appendChild(v);
    } else if (idDrive) {
        // Vídeo completo do Drive dentro da janela
        lbImagem.appendChild(criarIframeDrive(idDrive, card.dataset.titulo));
    } else if (card.dataset.video) {
        // Ainda sem link do Drive: abre o trecho curto, com controles e som
        const v = document.createElement('video');
        v.src = card.dataset.video;
        v.controls = true;
        v.autoplay = true;
        v.playsInline = true;
        lbImagem.appendChild(v);
    } else {
        // Card de imagem: usa a mesma imagem do card (a do --img no index.html)
        lbImagem.style.backgroundImage = getComputedStyle(card).backgroundImage;
    }

    // Botão "Ver completo" (abre o link em outra aba)
    lbLink.hidden = !linkValido;
    if (linkValido) {
        lbLink.href = link;
        // texto do botão: avisa quando o link é do YouTube
        lbLink.textContent = /youtu\.?be/i.test(link) ? 'Veja completo no YouTube ↗' : 'Veja completo ↗';
    }

    lbTitulo.textContent = card.dataset.titulo || '';
    lbCat.textContent = card.dataset.cat || '';
    lightbox.showModal();
});

// Ao fechar, limpa o conteúdo (para o vídeo parar)
lightbox.addEventListener('close', () => { if (!lightbox.open) lbImagem.innerHTML = ''; });
lightbox.querySelector('.fechar').addEventListener('click', () => lightbox.close());

// Clicar fora da caixa fecha
lightbox.addEventListener('click', e => {
    if (e.target === lightbox) lightbox.close();
});