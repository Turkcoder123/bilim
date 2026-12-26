#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
BILIM Education Center — kitap maglumatlary we PDF gollanmalary.

Bu faýl kitap maglumatlarynyň ýeke-täk çeşmesi:
  1) books.js  — saýt üçin özet maglumatlar (şu faýldan döreýär)
  2) books/*.pdf — her kitap üçin 2 sahypalyk okuw gollanmasy (fpdf2)

Işletmek:  python3 tools/make_books.py
Talap:     pip install fpdf2  (DejaVu Sans şriftleri Termux-da bar)
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOOKS_DIR = os.path.join(ROOT, 'books')
FONT_DIR = '/data/data/com.termux/files/usr/share/fonts/TTF'
FONT_REG = os.path.join(FONT_DIR, 'DejaVuSans.ttf')
FONT_BOLD = os.path.join(FONT_DIR, 'DejaVuSans-Bold.ttf')
FONT_ITAL = os.path.join(FONT_DIR, 'DejaVuSans-Oblique.ttf')

BOOKS = []


def book(title, author, level, lead, summary, points, cast_label, cast, words, ask):
    BOOKS.append({
        'title': title, 'author': author, 'level': level, 'lead': lead,
        'summary': summary, 'points': points, 'castLabel': cast_label,
        'cast': cast, 'words': words, 'ask': ask,
    })

book(
    'The Little Prince', 'Antoine de Saint-Exupéry', 'Elementary',
    'Kiçijik şazadanyň syýahaty we dostluk baradaky gysga erteki.',
    [
        'Uçarmanyň çölüne düşen awiator kiçijik bir oglan bilen duşuşýar. Oglan öz kiçijik '
        'planetasyndan, söýgüli gülünden we syýahat eden beýleki planetalaryndan gürrüň berýär.',
        'Ertekiler arkaly kitap dostlugyň, jogapkärçiligiň we adamyň ýürek bilen görmeginiň '
        'manysyny düşündirýär. Her ýaşdaky okuwçy üçin gysga, ýöne çuňňur hekaýa.',
    ],
    [
        'Awiator bilen kiçijik şazadanyň çölde duşuşygy',
        'Şazadanyň planetalaryň arasyndaky syýahaty',
        'Gül we tulki bilen dostluk sapagy',
        '«Ýürek bilen görmek» baradaky esasy pikir',
    ],
    'Baş gahrymanlar',
    [
        'Kiçijik şazada — kiçijik planetadan gelen oglan',
        'Awiator — çölde düşen uçarman',
        'Gül — şazadanyň söýgüli güli',
        'Tulki — dostlugyň manysyny düşündirýär',
    ],
    [('desert', 'çöl'), ('rose', 'gül'), ('star', 'ýyldyz'), ('friend', 'dost'), ('heart', 'ýürek')],
    [
        'Şazada näme üçin planetasyndan ugraýar?',
        'Tulki dostluk barada nämäni aýdýar?',
        'Kitapdaky «uly adamlar» nähili suratlandyrylýar?',
    ],
)

book(
    'Harry Potter', 'J.K. Rowling', 'Elementary',
    'Jady mekdebine çagrylan oglanyň dostlugy we batyrlygy barada hekaýa.',
    [
        'On bir ýaşly Harri Potter özüniň jadygöýdigini we Hudoglyň jady mekdebinde '
        'okamalydygyny bilýär. Mekdepde ol Ron we Hermiona bilen dostlaşýar.',
        'Üç dost bilelikde mekdebiň öňki taryhy baradaky syrlary açýar we kyn synaglara duş '
        'gelýär. Kitap dostluk, batyrlyk we dogry saýlaw etmek barada gürrüň berýär.',
    ],
    [
        'Harri jady mekdebine çagrylýar',
        'Ron we Hermiona bilen dostlugyň ösmegi',
        'Mekdepdäki syr we howply synaglar',
        'Batyrlyk we dogry saýlaw temasasy',
    ],
    'Baş gahrymanlar',
    [
        'Harri Potter — baş gahryman',
        'Ron Uizli — dosty',
        'Hermiona Granger — dosty',
        'Albus Dambldor — mekdebiň müdiri',
    ],
    [('wizard', 'jadygöý'), ('friend', 'dost'), ('school', 'mekdep'), ('courage', 'batyrlyk'), ('secret', 'syr')],
    [
        'Harri mekdepde kimler bilen dostlaşýar?',
        'Üç dost haýsy syry açýar?',
        'Batyrlyk kitapda nähili görkezilýär?',
    ],
)

book(
    'Animal World', 'DK', 'Elementary',
    'Dünýäniň haýwanlary barada suratly we düşnükli gollanma.',
    [
        'Kitap haýwanat dünýäsini toparlara bölüp düşündirýär: süýdemdirijiler, guşlar, '
        'balyklar we mör-möjekler. Her topar barada ýaşaýyş ýeri, iýmiti we gyzykly '
        'aýratynlyklary ýazylan.',
        'Suratlar we gysga düşündirişler okuwçylara haýwanlaryň adyny iňlis dilinde '
        'öwrenmäge we olaryň tebigatdaky ornuny düşünmäge kömek edýär.',
    ],
    [
        'Haýwanat dünýäsiniň esasy toparlary',
        'Ýaşaýyş ýerleri we tebigata uýgunlaşma',
        'Iňlis dilinde haýwan atlary we düşünjeler',
        'Suratly we faktlara esaslanan maglumat',
    ],
    'Esasy temalar',
    ['Süýdemdirijiler', 'Guşlar', 'Suw haýwanlary', 'Mör-möjekler'],
    [('habitat', 'ýaşaýyş ýeri'), ('mammal', 'süýdemdiriji'), ('bird', 'guş'), ('species', 'görnüş'), ('prey', 'ýyrtyjynyň iýmiti')],
    [
        'Haýwanlaryň haýsy toparlary bar?',
        'Ýaşaýyş ýerleri haýwanlaryň görnüşine nähili täsir edýär?',
        'Tebigatda iýmit zynjyry nähili işleýär?',
    ],
)

book(
    'Science Today', 'National Geographic', 'Elementary',
    'Häzirki zaman ylmynyň täzelikleri barada gysga makalalar.',
    [
        'Kitap energiýa, tehnologiýa, howa we adam saglygy ýaly möhüm temalary suratlar '
        'bilen beýan edýär. Her makala ylmyň gündelik durmuşymyzdaky ornuny görkezýär.',
        'Okuwçy täze sözleri we düşünjeleri iňlis dilinde öwrenýär, şeýle hem ylmy '
        'soraglara jogap gözlemegi endik edýär.',
    ],
    [
        'Ylmyň gündelik durmuşdaky orny',
        'Energiýa, tehnologiýa we saglyk temalary',
        'Faktlara esaslanan gysga makalalar',
        'Täze iňlis sözleri we düşünjeler',
    ],
    'Esasy temalar',
    ['Energiýa', 'Tehnologiýa', 'Howa we klimat', 'Adam saglygy'],
    [('science', 'ylm'), ('energy', 'energiýa'), ('climate', 'klimat'), ('research', 'gözleg işi'), ('invention', 'oýlap tapma')],
    [
        'Ylmyň haýsy pudaklary barada gürrüň berilýär?',
        'Gündelik durmuşda ylmyň täsiri nähili?',
        'Makalalaryň haýsysy saňa iň gyzykly göründi?',
    ],
)

book(
    'The Jungle Book', 'Rudyard Kipling', 'Pre-Intermediate',
    'Jeňňelde möjekleriň sürüsinde ulalan oglanyň hekaýasy.',
    [
        'Mowgli atly oglan jeňňelde möjekleriň sürüsinde ulalýar. Ol haýwanlaryň dilini '
        'öwrenýär we jeňňeliň kanunyna görä ýaşamagy başarýar.',
        'Emma ol adamlaryň dünýäsine dolanmaly bolýar. Kitap tebigat, kanun we haýwanlara '
        'hormat bilen garamak barada gürrüň berýär.',
    ],
    [
        'Mowliniň jeňňelde ulalmagy',
        'Haýwanlaryň dili we jeňňel kanuny',
        'Bagira we Baloo bilen dostlugy',
        'Adamlar bilen haýwanlar dünýäsiniň tapawudy',
    ],
    'Baş gahrymanlar',
    [
        'Mowgli — jeňňelde ulalan oglan',
        'Bagira — gara bar',
        'Baloo — aýy',
        'Şer-Han — gullukçy gaplaň',
    ],
    [('jungle', 'jeňňel'), ('wolf', 'möjek'), ('law', 'kanun'), ('pack', 'süri'), ('respect', 'hormat')],
    [
        'Mowgli jeňňelde nähili ýaşaýar?',
        'Bagira we Baloo oňa nähili kömek edýär?',
        'Jeňňeliň kanuny nämäni talap edýär?',
    ],
)

book(
    'Charlie and the Chocolate Factory', 'Roald Dahl', 'Pre-Intermediate',
    'Şokolad fabrikasyna çakylyk alan bäş çaga barada hekaýa.',
    [
        'Garry Willy Wonka öz fabrikasyny bäş çaga açyp görkezmäge çagyrýar. Fabrika özüne '
        'mahsus otaglar, geň maşynlar we süýjüler bilen doldur.',
        'Çagalar gyzyklanma we açgözlülik bilen synaglara girýärler, ýöne diňe biri dogry '
        'ýoly saýlaýar. Kitap terbiye, maşgala we dogry bolmak barada.',
    ],
    [
        'Bäş çaganyň fabrikadaky syýahaty',
        'Wonka we onuň geň otaglary',
        'Açgözlüligiň netijeleri',
        'Çarliniň maşgalasyna bolan söýgüsi',
    ],
    'Baş gahrymanlar',
    [
        'Çarli Baket — garyp oglan',
        'Willy Wonka — fabrihanyň hojaýyny',
        'Jo aga — Çarliniň ekleýjisi',
        'Augustus Gloop — iň köp iýýän çaga',
    ],
    [('factory', 'fabrika'), ('ticket', 'bilet'), ('greedy', 'açgözlü'), ('candy', 'süýji'), ('family', 'maşgala')],
    [
        'Näme üçin Çarli fabrikada saýlanýar?',
        'Beýleki çagalara näme boldy?',
        'Kitap nähili terbiýe sapagyny berýär?',
    ],
)

book(
    'Ocean Life', 'DK', 'Pre-Intermediate',
    'Okeanlaryň gyzmagyndan äpet deňiz jandarlaryna çenli suratly gollanma.',
    [
        'Kitap okeanyň gyzmagyndan başlap, deňiz düýbündäki bagyr geçelgelerine çenli '
        'suwasty dünýäni suratlar bilen açýar. Akulalar, kitler we ownuk deňiz jandarlary '
        'aýratyn bölümlerde görkezilýär.',
        'Okuwçy deňiz gurşawy, hapalanma we tebigaty goramak barada-da gysga maglumat alýar.',
    ],
    [
        'Okean gatlaklary we ýagtylyk zolaklary',
        'Deňiz jandarlarynyň uýgunlaşmalary',
        'Bagyr rifleri we olaryň howply ýagdaýy',
        'Deňiz gurşawyny goramak',
    ],
    'Esasy temalar',
    ['Okean gatlaklary', 'Bagyr rifleri', 'Äpet deňiz jandarlary', 'Deňiz gurşawy'],
    [('ocean', 'okean'), ('shark', 'akula'), ('whale', 'kit'), ('reef', 'rif'), ('pollution', 'hapalanma')],
    [
        'Okeanyň haýsy gatlaklary bar?',
        'Deňiz jandarlary suwda nähili ýaşaýar?',
        'Okean nämä üçin hapalanýar?',
    ],
)

book(
    'Space Today', 'National Geographic', 'Pre-Intermediate',
    'Planetalar, ýyldyzlar we kosmos gözlegleri barada suratly makalalar.',
    [
        'Kitap Gün ulgamynyň planetalaryny, ýyldyzlaryň döreýşini we kosmos stansiýalarynda '
        'işleýän alymlaryň işini düşündirýär.',
        'Diagrammalar we suratlar kosmosyň ölçeglerini düşnükli görkezýär, okuwçylar bolsa '
        'täze sözleri iňlis dilinde öwrenýär.',
    ],
    [
        'Gün ulgamynyň planetalary',
        'Ýyldyzlar we galaktikalar',
        'Kosmos stansiýalary we gözlegler',
        'Kosmosa uçuş tehnologiýasy',
    ],
    'Esasy temalar',
    ['Gün ulgamy', 'Ýyldyzlar we galaktikalar', 'Kosmos gözlegleri', 'Teleskoplar'],
    [('planet', 'planeta'), ('star', 'ýyldyz'), ('space', 'kosmos'), ('telescope', 'teleskop'), ('orbit', 'orbita')],
    [
        'Gün ulgamynda näçe planeta bar?',
        'Kosmos gözlegleri nämä üçin gerek?',
        'Teleskoplar nähili işleýär?',
    ],
)

book(
    'The Old Man and the Sea', 'Ernest Hemingway', 'Intermediate',
    'Uzak okeanda äpet balyk bilen göreşýän garry balykçynyň hekaýasy.',
    [
        'Santiago atly garry balykçy deňze çykýar we äpet bir balyk bilen uzak göreşe girýär. '
        'Ol birnäçe gün süýän söweşde sabyr we dözüm görkezýär.',
        'Kitap güýç, merdemlik we ynsanyň özi bilen göreşi barada gürrüň berýär. Gyzykly '
        'tarapy, waka diňe bir kiçijik gaýykda bolup geçýär.',
    ],
    [
        'Garry balykçynyň deňizdäki göreşi',
        'Manolin bilen arasyndaky dostluk',
        'Sabyr we dözümli bolmak',
        'Ýeňişiň we ýeňlişiň manysy',
    ],
    'Baş gahrymanlar',
    [
        'Santiago — garry balykçy',
        'Manolin — oňa kömek edýän oglan',
        'Äpet balyk — Santiagonyň duş gelen güýji',
    ],
    [('sea', 'deňiz'), ('fish', 'balyk'), ('patience', 'sabyr'), ('strength', 'güýç'), ('respect', 'hormat')],
    [
        'Santiago näme üçin deňze ýeke çykýar?',
        'Balyk bilen göreş nämäni aňladýar?',
        'Manolin oňa nähili täsir edýär?',
    ],
)

book(
    'Pride and Prejudice', 'Jane Austen', 'Intermediate',
    'Elizabet Bennet bilen Mr. Darçiniň gatnaşyklary barada roman.',
    [
        'Elizabet Bennet we Mr. Darçi ilki biri-birini düşünmeýär: olar bir-birini ulumsyz we '
        'guýçly hasaplaýar. Wagtyň geçmegi bilen olar öz garaýyşlarynyň nädogrudygyny görýär.',
        'Kitap 19-njy asyryň iňlis jemgyýetindäki maşgala, toý we gyzyň jemgyýetdäki orny '
        'meselesini açyp görkezýär.',
    ],
    [
        'Elizabet bilen Darçiniň gatnaşyklary',
        'Ilkinji täsiriň nädogry bolmagy',
        'Jemgyýetde toý we maşgala meselesi',
        'Düşünmek we bagyşlamak',
    ],
    'Baş gahrymanlar',
    [
        'Elizabet Bennet — baş gahryman',
        'Mr. Darçi — baý we guýçly adam',
        'Jane Bennet — Elizabetiň aýal dogany',
        'Mrs. Bennet — gyzlaryň ejesi',
    ],
    [('pride', 'buýsanç'), ('prejudice', 'öňünden çaklama'), ('marriage', 'nika'), ('family', 'maşgala'), ('opinion', 'pikir')],
    [
        'Elizabet Darçi barada ilki nämäni pikir edýär?',
        'Gatnaşyklar nähili üýtgäp başlaýar?',
        'Kitapda jemgyýetiň täsiri nähili görkezilýär?',
    ],
)

book(
    'Human Body', 'DK', 'Intermediate',
    'Adam bedeniniň gurluşy we işleýşi barada suratly düşündiriş.',
    [
        'Kitap süňkleri, myşsalary, gan aýlanyş ulgamyny, nerw ulgamyny we beýnini düşnükli '
        'suratlar bilen düşündirýär.',
        'Her bölümde bedeniň gündelik işleýşi mysallar bilen görkezilýär: dem almak, iýmit '
        'siňdirmek, hereket etmek we daş-töwerege jogap bermek.',
    ],
    [
        'Süňk we myşsa ulgamy',
        'Ýürek we gan aýlanyşy',
        'Beýni we nerw ulgamy',
        'Iýmit siňdiriş we dem almak',
    ],
    'Esasy temalar',
    ['Süňk ulgamy', 'Myşsalar', 'Ýürek we gan', 'Beýni we nerwler'],
    [('heart', 'ýürek'), ('brain', 'beýni'), ('muscle', 'myşsa'), ('blood', 'gan'), ('breathing', 'dem almak')],
    [
        'Ýürek nähili işleýär?',
        'Beýni bedene nähili buýruk berýär?',
        'Iýmit siňdirilişi nähili bolýar?',
    ],
)

book(
    'Technology Today', 'National Geographic', 'Intermediate',
    'Robotlar, emeli intellekt we täze tehnologiýalar barada makalalar.',
    [
        'Kitap robotlaryň, emeli intellektiň, internetiň we arassa energiýanyň häzirki durmuny '
        'suratlar bilen beýan edýär.',
        'Makalalar tehnologiýanyň peýdasyny we çäklendirmelerini deňäp görkezýär, '
        'okuwçylara tankydy pikirlenmäge itergi berýär.',
    ],
    [
        'Robotlar we önümçilik',
        'Emeli intellekt we onuň çäkleri',
        'Internet we maglumat howpsuzlygy',
        'Arassa energiýa çeşmeleri',
    ],
    'Esasy temalar',
    ['Robotlar', 'Emeli intellekt', 'Maglumat howpsuzlygy', 'Arassa energiýa'],
    [('robot', 'robot'), ('intelligence', 'intellekt'), ('security', 'howpsuzlyk'), ('energy', 'energiýa'), ('machine', 'maşyn')],
    [
        'Robotlar haýsy işlerde ulanylýar?',
        'Emeli intellektiň haýsy çäkleri bar?',
        'Maglumat howpsuzlygy nämä üçin möhüm?',
    ],
)

book(
    '1984', 'George Orwell', 'Advanced',
    'Gözegçilik astyndaky jemgyýetde hakykaty gözlemek barada roman.',
    [
        'Winston Smit Ulular diýilýän ulgamyň işgäri, ýöne ol geçmişiň we hakykatyň nähili '
        'üýtgedilýändigini görýär. Ol öz pikirlerini gizläp ýazmaga başlaýar.',
        'Kitap azatlyk, dil, ýat we gözegçilik barada gürrüň edýär we her bir adamyň pikirini '
        'goramagyň ähmiýetini görkezýär.',
    ],
    [
        'Ulular ulgamynyň gözegçiligi',
        'Hakykatyň üýtgedilmegi we dil',
        'Winstonyň gizlin ýazgylary',
        'Azatlyk we şahsy pikiriň manysy',
    ],
    'Baş gahrymanlar',
    [
        'Winston Smit — ulgamyň işgäri',
        'Juliýa — Winstonyň tanşy',
        "O'Briýen — partiýanyň işgäri",
        'Ulular — ulgam we onuň gözegçiligi',
    ],
    [('freedom', 'azatlyk'), ('surveillance', 'gözegçilik'), ('truth', 'hakykat'), ('memory', 'ýat'), ('thought', 'pikir')],
    [
        'Ulular nähili gözegçilik edýär?',
        'Winston näme üçin ýazgy ýazýar?',
        'Dil bilen pikir nähili baglanyşykly?',
    ],
)

book(
    'Hamlet', 'William Shakespeare', 'Advanced',
    'Ar almak isleýän Daniýa şazadasynyň hekaýasy.',
    [
        'Daniýa şazadasy Hamlet atasynyň ölümi barada hakykaty bilýär we ondan ar almak hakda '
        'oýlanýar. Ol dogry pursaty garaşýar, ýöne her ädim täze şübhe getirýär.',
        'Kitap ar, ynam, ýalan we karar bermek barada gürrüň edýär; okuwçy üçin dil taýdan hem '
        'baý çeşme.',
    ],
    [
        'Hamletiň şübhesi we oýlanyşygy',
        'Klawdi bilen garşylyk',
        'Ofeliýanyň ykbaly',
        'Ar we dogry karar meselesi',
    ],
    'Baş gahrymanlar',
    [
        'Hamlet — Daniýa şazadasy',
        'Klawdi — atasynyň dogany',
        'Ofeliýa — Hamletiň söýgülisi',
        'Gertruda — şazadanyň ejesi',
    ],
    [('revenge', 'ar almak'), ('doubt', 'şübhe'), ('truth', 'hakykat'), ('guilt', 'günä'), ('decision', 'karar')],
    [
        'Hamlet näme üçin dogry pursaty garaşýar?',
        'Ofeliýanyň ykbaly nähili bolýar?',
        'Kitapda ar almak dogrymy?',
    ],
)

book(
    'Ancient Civilizations', 'DK', 'Advanced',
    'Gadymy Müsür, Mesopotamiýa we beýleki irki siwilizasiýalar.',
    [
        'Kitap piramidalary, ýazuw ulgamyny we gadymy şäherleriň gurluşyny suratlar bilen '
        'düşündirýär. Müsür, Mesopotamiýa, Hindi derýasynyň we Hytaýyň irki siwilizasiýalary '
        'aýratyn bölümlerde görkezilýär.',
        'Okuwçy gadymy tehnologiýalaryň, söwdanyň we dini ynançlaryň nähili dörändigini öwrenýär.',
    ],
    [
        'Nilus we Mesopotamiýa siwilizasiýalary',
        'Piramidalar we ybadathanalar',
        'Ýazuw ulgamynyň döreýşi',
        'Söwda we şäherleriň ösmegi',
    ],
    'Esasy temalar',
    ['Gadymy Müsür', 'Mesopotamiýa', 'Hindi derýasy siwilizasiýasy', 'Gadymy Hytaý'],
    [('ancient', 'gadymy'), ('civilization', 'siwilizasiýa'), ('pyramid', 'piramida'), ('trade', 'söwda'), ('writing', 'ýazuw')],
    [
        'Iň irki siwilizasiýalar nirelerde döräpdir?',
        'Piramidalar nämä üçin gurlupdyr?',
        'Ýazuw ulgamynyň ösmegi nämäni üýtgetdi?',
    ],
)

book(
    'Universe Today', 'National Geographic', 'Advanced',
    'Älemiň gurluşy, galaktikalar we kosmos gözlegleri.',
    [
        'Kitap älemiň gurluşyny, galaktikalary, ýyldyzlaryň ömrüni we gara deşikleriň '
        'tebigatyny düşündirýär.',
        'Teleskoplaryň beren maglumatlary we geljekdäki kosmos missiýalary barada gysga '
        'makalalar hem bar.',
    ],
    [
        'Älemiň giňelmegi we gurluşy',
        'Galaktikalar we ýyldyzlar',
        'Gara deşikler',
        'Teleskoplar we geljekdäki missiýalar',
    ],
    'Esasy temalar',
    ['Älemiň gurluşy', 'Galaktikalar', 'Gara deşikler', 'Teleskoplar'],
    [('universe', 'älem'), ('galaxy', 'galaktika'), ('black hole', 'gara deşik'), ('telescope', 'teleskop'), ('expansion', 'giňelmek')],
    [
        'Älem nähili gurluşly?',
        'Gara deşik nähili döreýär?',
        'Teleskoplaryň kömegi bilen nämäni bildik?',
    ],
)

# --- BUILD ---
INK = (17, 17, 17)
INK2 = (43, 43, 43)
MUTED = (76, 76, 76)
ACCENT = (10, 59, 209)
LINE = (226, 226, 226)


def slug(text):
    s = text.lower()
    s = s.replace('ä', 'a').replace('ö', 'o').replace('ü', 'u')
    s = s.replace('ý', 'y').replace('ň', 'n').replace('ş', 's').replace('ž', 'z')
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s or 'kitap'


def new_pdf():
    from fpdf import FPDF

    pdf = FPDF(orientation='P', unit='mm', format='A4')
    pdf.set_margins(20, 18, 20)
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_font(family='DejaVu', style='', fname=FONT_REG)
    pdf.add_font(family='DejaVu', style='B', fname=FONT_BOLD)
    pdf.add_font(family='DejaVu', style='I', fname=FONT_ITAL)
    return pdf


def heading(pdf, text, size=14, gap=2):
    pdf.set_font('DejaVu', 'B', size)
    pdf.set_text_color(*INK)
    pdf.multi_cell(0, 8, text)
    pdf.ln(gap)


def para(pdf, text, size=11, style='', color=INK2, lh=6):
    pdf.set_font('DejaVu', style, size)
    pdf.set_text_color(*color)
    pdf.multi_cell(0, lh, text)
    pdf.ln(2.5)


def rule(pdf):
    pdf.set_draw_color(*LINE)
    pdf.set_line_width(0.3)
    y = pdf.get_y() + 1.5
    pdf.line(20, y, 190, y)
    pdf.set_y(y + 3.5)


def make_pdf(item, index, total):
    pdf = new_pdf()
    title = item['title']

    def footer():
        pdf.set_y(-15)
        pdf.set_font('DejaVu', '', 8)
        pdf.set_text_color(*MUTED)
        pdf.cell(0, 5, 'BILIM Education Center · %s · %d sahypa' % (title, pdf.page_no()), align='C')

    pdf.footer = footer
    pdf.set_title(title + ' — okuw gollanmasy')
    pdf.set_author('BILIM Education Center')
    pdf.set_subject('Okuw gollanmasy: ' + title)

    pdf.add_page()
    pdf.set_font('DejaVu', 'B', 9)
    pdf.set_text_color(*ACCENT)
    pdf.cell(0, 5, 'BILIM EDUCATION CENTER · OKUW GOLLANMASY', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('DejaVu', '', 9)
    pdf.set_text_color(*MUTED)
    pdf.cell(0, 5, 'Kitap %d / %d · %s dereje' % (index, total, item['level']), new_x='LMARGIN', new_y='NEXT')
    pdf.ln(9)

    pdf.set_font('DejaVu', 'B', 24)
    pdf.set_text_color(*INK)
    pdf.multi_cell(0, 11, title)
    pdf.ln(1)
    pdf.set_font('DejaVu', '', 12)
    pdf.set_text_color(*MUTED)
    pdf.multi_cell(0, 6, item['author'])
    pdf.ln(3)
    rule(pdf)

    para(pdf, item['lead'], size=12, style='I', color=INK2, lh=7)
    pdf.ln(2)

    heading(pdf, 'Mazmuny')
    for p in item['summary']:
        para(pdf, p)

    heading(pdf, 'Esasy pikirler')
    for pt in item['points']:
        para(pdf, '— ' + pt, lh=6.5)

    pdf.add_page()
    heading(pdf, item['castLabel'])
    for c in item['cast']:
        para(pdf, '— ' + c, lh=6.5)

    heading(pdf, 'Peýdaly sözler')
    pdf.set_font('DejaVu', 'B', 9)
    pdf.set_text_color(*MUTED)
    pdf.cell(85, 7, 'IŇLISÇE', border='B')
    pdf.cell(85, 7, 'TÜRKMENÇE', border='B', new_x='LMARGIN', new_y='NEXT')
    pdf.set_text_color(*INK2)
    for en, tk in item['words']:
        pdf.set_font('DejaVu', 'B', 11)
        pdf.cell(85, 8, en, border='B')
        pdf.set_font('DejaVu', '', 11)
        pdf.cell(85, 8, tk, border='B', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(6)

    heading(pdf, 'Soraglar')
    for i, q in enumerate(item['ask'], 1):
        para(pdf, '%d. %s' % (i, q), lh=6.5)

    pdf.ln(2)
    pdf.set_fill_color(235, 235, 235)
    pdf.set_text_color(*MUTED)
    pdf.set_font('DejaVu', '', 9)
    pdf.multi_cell(
        0, 6,
        'Bu gollanma BILIM Education Center üçin öz sözlerimiz bilen taýýarlanyldy: kitabyň '
        'mazmuny, esasy pikirleri, söz baýlygy we soraglar. Asyl kitabyň teksti däl.',
        fill=True)

    out = os.path.join(BOOKS_DIR, slug(title) + '.pdf')
    pdf.output(out)
    return out, pdf.page_no()


def main():
    os.makedirs(BOOKS_DIR, exist_ok=True)
    info = {}
    for i, item in enumerate(BOOKS, 1):
        path, pages = make_pdf(item, i, len(BOOKS))
        rel = 'books/' + os.path.basename(path)
        info[item['title']] = {
            'lead': item['lead'],
            'summary': item['summary'],
            'points': item['points'],
            'castLabel': item['castLabel'],
            'cast': item['cast'],
            'words': [{'en': en, 'tk': tk} for en, tk in item['words']],
            'ask': item['ask'],
            'pdf': rel,
            'pages': pages,
        }
        print('  %-34s %-44s %d sahypa, %d KB' % (
            item['title'], rel, pages, os.path.getsize(path) // 1024))

    js = ('// BILIM Education Center — kitap özet maglumatlary (books.js)\n'
          '// Bu faýl tools/make_books.py tarapyndan döredilýär; PDF-ler hem şol ýerden çykýar.\n'
          'const BOOK_INFO = ' +
          json.dumps(info, ensure_ascii=False, indent=2) + ';\n')
    with open(os.path.join(ROOT, 'books.js'), 'w', encoding='utf-8') as fh:
        fh.write(js)
    print('books.js ýazyldy: %d kitap, %d baýt' % (len(info), len(js.encode('utf-8'))))


if __name__ == '__main__':
    main()

