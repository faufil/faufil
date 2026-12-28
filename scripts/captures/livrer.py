# Recadre et compresse les prises pour le site et la doc, sous leurs noms de fichiers.
#   python3 livrer.py images <captures Coordination> <sortie> [fr|en]
#   python3 livrer.py videos <vidéos Coordination> <sortie>
#   python3 livrer.py details <prises de capture-details.mjs> <sortie> [fr|en]
#   python3 livrer.py gestes <vidéos Coordination> <sortie>
# Boîtes en points d'une fenêtre de 1440 x 900 : à ajuster quand l'interface bouge.
import glob, os, subprocess, sys
from PIL import Image

TAILLE_DOC, POIDS_DOC, POIDS_VIDEO = (1600, 1000), 185_000, 2_000_000
SITE = {
    'operation': ('01-coordination', (224, 112, 1440, 892)),
    'positions': ('05-intervention-de-pres', (564, 112, 1440, 900)),
    'itineraires': ('06-routage', (224, 112, 1044, 475)),
    'alerte': ('15-alerte', (224, 412, 563, 698)),
    'conversation': ('08-messages', (336, 112, 858, 500)),
    'calques': ('17-calque-selon-attribut', (224, 112, 1440, 900)),
    'journal': ('09-journal', (224, 112, 563, 790)),
}
DOC = {
    'pilotage': '01-coordination', 'vue-compacte': '04-coordination-compacte', 'photo-aerienne': '03-coordination-photo-aerienne',
    'points': '10-points', 'zone': '05-intervention-de-pres', 'routage': '06-routage', 'nouveau-routage': '07-nouveau-routage',
    'repartition': '07b-apercu-de-la-repartition', 'messages': '08-messages', 'journal': '09-journal', 'calques': '11-calques',
    'calque-attribut': '17-calque-selon-attribut', 'equipage': '16-equipage', 'check-in-manque': '15-alerte', 'rejeu': '12-rejeu',
    'parametres': '13-parametres',
}
ARBRE = ('17-calque-selon-attribut', (224, 112, 562, 662))
VIDEOS = {
    '01': 'suivi-en-direct', '02': 'envoyer-un-moyen', '03': 'routage', '04': 'messages', '05': 'sos', '06': 'check-in-manque',
    '07': 'sortie-en-solo', '08': 'nouveau-point', '09': 'dessiner-une-zone', '10': 'calques', '11': 'journal', '13': 'fonds-de-carte',
}


# Vidéos d'un seul geste, cadrées sur le panneau, en points de la fenêtre filmée en double densité.
CALQUES = (224, 112, 1200, 810)
GESTES = {'18-affecter-une-personne': (224, 112, 664, 810), '19-dessiner-un-objet': CALQUES, '20-importer-un-fichier': CALQUES, '21-caler-une-image': CALQUES}


def ouvrir(source, nom, boite=None):
    fichier = f'{source}/{nom}.png'
    if not os.path.exists(fichier):
        return print(f'{nom} : prise absente, passée')
    im = Image.open(fichier).convert('RGB')
    return im.crop([v * im.width // 1440 for v in boite]) if boite else im


def webp(im, fichier, poids=None, taille=None):
    """Baisse la qualité jusqu'à tenir dans le poids demandé."""
    if im is None:
        return
    if taille:
        im = im.resize(taille, Image.LANCZOS)
    os.makedirs(os.path.dirname(fichier), exist_ok=True)
    for qualite in (86, 80, 74, 68, 62, 56, 50):
        im.save(fichier, quality=qualite, method=6)
        if not poids or os.path.getsize(fichier) < poids:
            break
    else:
        sys.exit(f'{fichier} : trop lourd')
    print(f'{fichier} {im.width}x{im.height} {os.path.getsize(fichier) // 1000} Ko')


def images(source, sortie, langue='fr'):
    if langue == 'fr':
        for nom, (prise, boite) in SITE.items():
            webp(ouvrir(source, prise, boite), f'{sortie}/site/{nom}.webp', taille=(2000, 1296) if nom == 'calques' else None)
    doc = f'{sortie}/doc/{langue}/coordination'
    for nom, prise in DOC.items():
        webp(ouvrir(source, prise), f'{doc}/{nom}.webp', POIDS_DOC, TAILLE_DOC)
    webp(ouvrir(source, *ARBRE), f'{doc}/calques-arbre.webp', POIDS_DOC)


def details(source, sortie, langue='fr'):
    """Déjà cadrées par `capture-details.mjs` : seulement compressées."""
    for fichier in sorted(glob.glob(f'{source}/*.png')):
        nom = os.path.basename(fichier)[:-4]
        if not nom.endswith('-rate'):
            webp(ouvrir(source, nom), f'{sortie}/doc/{langue}/coordination/{nom}.webp', POIDS_DOC)


def encoder(prise, filtre, sortie, nom):
    """Baisse la qualité jusqu'à tenir dans le poids demandé, puis tire l'image d'attente."""
    os.makedirs(sortie, exist_ok=True)
    ffmpeg, fichier = ['ffmpeg', '-v', 'error', '-y'], f'{sortie}/{nom}.mp4'
    for crf in ('24', '27', '30'):
        subprocess.run([*ffmpeg, '-i', prise, '-an', '-vf', filtre, '-r', '24', '-c:v', 'libx264', '-preset', 'medium',
                        '-crf', crf, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', fichier], check=True)
        if os.path.getsize(fichier) < POIDS_VIDEO:
            break
    else:
        sys.exit(f'{fichier} : trop lourd')
    subprocess.run([*ffmpeg, '-ss', '1', '-i', fichier, '-frames:v', '1', '-q:v', '3', f'{sortie}/{nom}.jpg'], check=True)
    print(f'{fichier} {os.path.getsize(fichier) // 1000} Ko')


def videos(source, sortie):
    for numero, nom in VIDEOS.items():
        prise = glob.glob(f'{source}/{numero}-*.mp4')
        if not prise:
            print(f'{nom} : prise absente, passée')
            continue
        # L'en-tête de l'app (147 px) est coupé : il n'apprend rien et réduit la carte.
        encoder(prise[0], 'crop=1920:933:0:147,scale=1280:622:flags=lanczos', sortie, nom)


def gestes(source, sortie):
    for prise, (x0, y0, x1, y1) in GESTES.items():
        if os.path.exists(f'{source}/{prise}.mp4'):
            encoder(f'{source}/{prise}.mp4', f'crop={(x1 - x0) * 2}:{(y1 - y0) * 2}:{x0 * 2}:{y0 * 2}', sortie, prise[3:])


{'images': images, 'videos': videos, 'details': details, 'gestes': gestes}[sys.argv[1]](*sys.argv[2:])
