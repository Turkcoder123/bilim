// BILIM Education Center — kitap özet maglumatlary (books.js)
// Bu faýl tools/make_books.py tarapyndan döredilýär; PDF-ler hem şol ýerden çykýar.
let BOOK_INFO = {
  "The Little Prince": {
    "lead": "Kiçijik şazadanyň syýahaty we dostluk baradaky gysga erteki.",
    "summary": [
      "Uçarmanyň çölüne düşen awiator kiçijik bir oglan bilen duşuşýar. Oglan öz kiçijik planetasyndan, söýgüli gülünden we syýahat eden beýleki planetalaryndan gürrüň berýär.",
      "Ertekiler arkaly kitap dostlugyň, jogapkärçiligiň we adamyň ýürek bilen görmeginiň manysyny düşündirýär. Her ýaşdaky okuwçy üçin gysga, ýöne çuňňur hekaýa."
    ],
    "points": [
      "Awiator bilen kiçijik şazadanyň çölde duşuşygy",
      "Şazadanyň planetalaryň arasyndaky syýahaty",
      "Gül we tulki bilen dostluk sapagy",
      "«Ýürek bilen görmek» baradaky esasy pikir"
    ],
    "castLabel": "Baş gahrymanlar",
    "cast": [
      "Kiçijik şazada — kiçijik planetadan gelen oglan",
      "Awiator — çölde düşen uçarman",
      "Gül — şazadanyň söýgüli güli",
      "Tulki — dostlugyň manysyny düşündirýär"
    ],
    "words": [
      {
        "en": "desert",
        "tk": "çöl"
      },
      {
        "en": "rose",
        "tk": "gül"
      },
      {
        "en": "star",
        "tk": "ýyldyz"
      },
      {
        "en": "friend",
        "tk": "dost"
      },
      {
        "en": "heart",
        "tk": "ýürek"
      }
    ],
    "ask": [
      "Şazada näme üçin planetasyndan ugraýar?",
      "Tulki dostluk barada nämäni aýdýar?",
      "Kitapdaky «uly adamlar» nähili suratlandyrylýar?"
    ],
    "pdf": "books/the-little-prince.pdf",
    "pages": 2
  },
  "Harry Potter": {
    "lead": "Jady mekdebine çagrylan oglanyň dostlugy we batyrlygy barada hekaýa.",
    "summary": [
      "On bir ýaşly Harri Potter özüniň jadygöýdigini we Hudoglyň jady mekdebinde okamalydygyny bilýär. Mekdepde ol Ron we Hermiona bilen dostlaşýar.",
      "Üç dost bilelikde mekdebiň öňki taryhy baradaky syrlary açýar we kyn synaglara duş gelýär. Kitap dostluk, batyrlyk we dogry saýlaw etmek barada gürrüň berýär."
    ],
    "points": [
      "Harri jady mekdebine çagrylýar",
      "Ron we Hermiona bilen dostlugyň ösmegi",
      "Mekdepdäki syr we howply synaglar",
      "Batyrlyk we dogry saýlaw temasasy"
    ],
    "castLabel": "Baş gahrymanlar",
    "cast": [
      "Harri Potter — baş gahryman",
      "Ron Uizli — dosty",
      "Hermiona Granger — dosty",
      "Albus Dambldor — mekdebiň müdiri"
    ],
    "words": [
      {
        "en": "wizard",
        "tk": "jadygöý"
      },
      {
        "en": "friend",
        "tk": "dost"
      },
      {
        "en": "school",
        "tk": "mekdep"
      },
      {
        "en": "courage",
        "tk": "batyrlyk"
      },
      {
        "en": "secret",
        "tk": "syr"
      }
    ],
    "ask": [
      "Harri mekdepde kimler bilen dostlaşýar?",
      "Üç dost haýsy syry açýar?",
      "Batyrlyk kitapda nähili görkezilýär?"
    ],
    "pdf": "books/harry-potter.pdf",
    "pages": 2
  },
  "Animal World": {
    "lead": "Dünýäniň haýwanlary barada suratly we düşnükli gollanma.",
    "summary": [
      "Kitap haýwanat dünýäsini toparlara bölüp düşündirýär: süýdemdirijiler, guşlar, balyklar we mör-möjekler. Her topar barada ýaşaýyş ýeri, iýmiti we gyzykly aýratynlyklary ýazylan.",
      "Suratlar we gysga düşündirişler okuwçylara haýwanlaryň adyny iňlis dilinde öwrenmäge we olaryň tebigatdaky ornuny düşünmäge kömek edýär."
    ],
    "points": [
      "Haýwanat dünýäsiniň esasy toparlary",
      "Ýaşaýyş ýerleri we tebigata uýgunlaşma",
      "Iňlis dilinde haýwan atlary we düşünjeler",
      "Suratly we faktlara esaslanan maglumat"
    ],
    "castLabel": "Esasy temalar",
    "cast": [
      "Süýdemdirijiler",
      "Guşlar",
      "Suw haýwanlary",
      "Mör-möjekler"
    ],
    "words": [
      {
        "en": "habitat",
        "tk": "ýaşaýyş ýeri"
      },
      {
        "en": "mammal",
        "tk": "süýdemdiriji"
      },
      {
        "en": "bird",
        "tk": "guş"
      },
      {
        "en": "species",
        "tk": "görnüş"
      },
      {
        "en": "prey",
        "tk": "ýyrtyjynyň iýmiti"
      }
    ],
    "ask": [
      "Haýwanlaryň haýsy toparlary bar?",
      "Ýaşaýyş ýerleri haýwanlaryň görnüşine nähili täsir edýär?",
      "Tebigatda iýmit zynjyry nähili işleýär?"
    ],
    "pdf": "books/animal-world.pdf",
    "pages": 2
  },
  "Science Today": {
    "lead": "Häzirki zaman ylmynyň täzelikleri barada gysga makalalar.",
    "summary": [
      "Kitap energiýa, tehnologiýa, howa we adam saglygy ýaly möhüm temalary suratlar bilen beýan edýär. Her makala ylmyň gündelik durmuşymyzdaky ornuny görkezýär.",
      "Okuwçy täze sözleri we düşünjeleri iňlis dilinde öwrenýär, şeýle hem ylmy soraglara jogap gözlemegi endik edýär."
    ],
    "points": [
      "Ylmyň gündelik durmuşdaky orny",
      "Energiýa, tehnologiýa we saglyk temalary",
      "Faktlara esaslanan gysga makalalar",
      "Täze iňlis sözleri we düşünjeler"
    ],
    "castLabel": "Esasy temalar",
    "cast": [
      "Energiýa",
      "Tehnologiýa",
      "Howa we klimat",
      "Adam saglygy"
    ],
    "words": [
      {
        "en": "science",
        "tk": "ylm"
      },
      {
        "en": "energy",
        "tk": "energiýa"
      },
      {
        "en": "climate",
        "tk": "klimat"
      },
      {
        "en": "research",
        "tk": "gözleg işi"
      },
      {
        "en": "invention",
        "tk": "oýlap tapma"
      }
    ],
    "ask": [
      "Ylmyň haýsy pudaklary barada gürrüň berilýär?",
      "Gündelik durmuşda ylmyň täsiri nähili?",
      "Makalalaryň haýsysy saňa iň gyzykly göründi?"
    ],
    "pdf": "books/science-today.pdf",
    "pages": 2
  },
  "The Jungle Book": {
    "lead": "Jeňňelde möjekleriň sürüsinde ulalan oglanyň hekaýasy.",
    "summary": [
      "Mowgli atly oglan jeňňelde möjekleriň sürüsinde ulalýar. Ol haýwanlaryň dilini öwrenýär we jeňňeliň kanunyna görä ýaşamagy başarýar.",
      "Emma ol adamlaryň dünýäsine dolanmaly bolýar. Kitap tebigat, kanun we haýwanlara hormat bilen garamak barada gürrüň berýär."
    ],
    "points": [
      "Mowliniň jeňňelde ulalmagy",
      "Haýwanlaryň dili we jeňňel kanuny",
      "Bagira we Baloo bilen dostlugy",
      "Adamlar bilen haýwanlar dünýäsiniň tapawudy"
    ],
    "castLabel": "Baş gahrymanlar",
    "cast": [
      "Mowgli — jeňňelde ulalan oglan",
      "Bagira — gara bar",
      "Baloo — aýy",
      "Şer-Han — gullukçy gaplaň"
    ],
    "words": [
      {
        "en": "jungle",
        "tk": "jeňňel"
      },
      {
        "en": "wolf",
        "tk": "möjek"
      },
      {
        "en": "law",
        "tk": "kanun"
      },
      {
        "en": "pack",
        "tk": "süri"
      },
      {
        "en": "respect",
        "tk": "hormat"
      }
    ],
    "ask": [
      "Mowgli jeňňelde nähili ýaşaýar?",
      "Bagira we Baloo oňa nähili kömek edýär?",
      "Jeňňeliň kanuny nämäni talap edýär?"
    ],
    "pdf": "books/the-jungle-book.pdf",
    "pages": 2
  },
  "Charlie and the Chocolate Factory": {
    "lead": "Şokolad fabrikasyna çakylyk alan bäş çaga barada hekaýa.",
    "summary": [
      "Garry Willy Wonka öz fabrikasyny bäş çaga açyp görkezmäge çagyrýar. Fabrika özüne mahsus otaglar, geň maşynlar we süýjüler bilen doldur.",
      "Çagalar gyzyklanma we açgözlülik bilen synaglara girýärler, ýöne diňe biri dogry ýoly saýlaýar. Kitap terbiye, maşgala we dogry bolmak barada."
    ],
    "points": [
      "Bäş çaganyň fabrikadaky syýahaty",
      "Wonka we onuň geň otaglary",
      "Açgözlüligiň netijeleri",
      "Çarliniň maşgalasyna bolan söýgüsi"
    ],
    "castLabel": "Baş gahrymanlar",
    "cast": [
      "Çarli Baket — garyp oglan",
      "Willy Wonka — fabrihanyň hojaýyny",
      "Jo aga — Çarliniň ekleýjisi",
      "Augustus Gloop — iň köp iýýän çaga"
    ],
    "words": [
      {
        "en": "factory",
        "tk": "fabrika"
      },
      {
        "en": "ticket",
        "tk": "bilet"
      },
      {
        "en": "greedy",
        "tk": "açgözlü"
      },
      {
        "en": "candy",
        "tk": "süýji"
      },
      {
        "en": "family",
        "tk": "maşgala"
      }
    ],
    "ask": [
      "Näme üçin Çarli fabrikada saýlanýar?",
      "Beýleki çagalara näme boldy?",
      "Kitap nähili terbiýe sapagyny berýär?"
    ],
    "pdf": "books/charlie-and-the-chocolate-factory.pdf",
    "pages": 2
  },
  "Ocean Life": {
    "lead": "Okeanlaryň gyzmagyndan äpet deňiz jandarlaryna çenli suratly gollanma.",
    "summary": [
      "Kitap okeanyň gyzmagyndan başlap, deňiz düýbündäki bagyr geçelgelerine çenli suwasty dünýäni suratlar bilen açýar. Akulalar, kitler we ownuk deňiz jandarlary aýratyn bölümlerde görkezilýär.",
      "Okuwçy deňiz gurşawy, hapalanma we tebigaty goramak barada-da gysga maglumat alýar."
    ],
    "points": [
      "Okean gatlaklary we ýagtylyk zolaklary",
      "Deňiz jandarlarynyň uýgunlaşmalary",
      "Bagyr rifleri we olaryň howply ýagdaýy",
      "Deňiz gurşawyny goramak"
    ],
    "castLabel": "Esasy temalar",
    "cast": [
      "Okean gatlaklary",
      "Bagyr rifleri",
      "Äpet deňiz jandarlary",
      "Deňiz gurşawy"
    ],
    "words": [
      {
        "en": "ocean",
        "tk": "okean"
      },
      {
        "en": "shark",
        "tk": "akula"
      },
      {
        "en": "whale",
        "tk": "kit"
      },
      {
        "en": "reef",
        "tk": "rif"
      },
      {
        "en": "pollution",
        "tk": "hapalanma"
      }
    ],
    "ask": [
      "Okeanyň haýsy gatlaklary bar?",
      "Deňiz jandarlary suwda nähili ýaşaýar?",
      "Okean nämä üçin hapalanýar?"
    ],
    "pdf": "books/ocean-life.pdf",
    "pages": 2
  },
  "Space Today": {
    "lead": "Planetalar, ýyldyzlar we kosmos gözlegleri barada suratly makalalar.",
    "summary": [
      "Kitap Gün ulgamynyň planetalaryny, ýyldyzlaryň döreýşini we kosmos stansiýalarynda işleýän alymlaryň işini düşündirýär.",
      "Diagrammalar we suratlar kosmosyň ölçeglerini düşnükli görkezýär, okuwçylar bolsa täze sözleri iňlis dilinde öwrenýär."
    ],
    "points": [
      "Gün ulgamynyň planetalary",
      "Ýyldyzlar we galaktikalar",
      "Kosmos stansiýalary we gözlegler",
      "Kosmosa uçuş tehnologiýasy"
    ],
    "castLabel": "Esasy temalar",
    "cast": [
      "Gün ulgamy",
      "Ýyldyzlar we galaktikalar",
      "Kosmos gözlegleri",
      "Teleskoplar"
    ],
    "words": [
      {
        "en": "planet",
        "tk": "planeta"
      },
      {
        "en": "star",
        "tk": "ýyldyz"
      },
      {
        "en": "space",
        "tk": "kosmos"
      },
      {
        "en": "telescope",
        "tk": "teleskop"
      },
      {
        "en": "orbit",
        "tk": "orbita"
      }
    ],
    "ask": [
      "Gün ulgamynda näçe planeta bar?",
      "Kosmos gözlegleri nämä üçin gerek?",
      "Teleskoplar nähili işleýär?"
    ],
    "pdf": "books/space-today.pdf",
    "pages": 2
  },
  "The Old Man and the Sea": {
    "lead": "Uzak okeanda äpet balyk bilen göreşýän garry balykçynyň hekaýasy.",
    "summary": [
      "Santiago atly garry balykçy deňze çykýar we äpet bir balyk bilen uzak göreşe girýär. Ol birnäçe gün süýän söweşde sabyr we dözüm görkezýär.",
      "Kitap güýç, merdemlik we ynsanyň özi bilen göreşi barada gürrüň berýär. Gyzykly tarapy, waka diňe bir kiçijik gaýykda bolup geçýär."
    ],
    "points": [
      "Garry balykçynyň deňizdäki göreşi",
      "Manolin bilen arasyndaky dostluk",
      "Sabyr we dözümli bolmak",
      "Ýeňişiň we ýeňlişiň manysy"
    ],
    "castLabel": "Baş gahrymanlar",
    "cast": [
      "Santiago — garry balykçy",
      "Manolin — oňa kömek edýän oglan",
      "Äpet balyk — Santiagonyň duş gelen güýji"
    ],
    "words": [
      {
        "en": "sea",
        "tk": "deňiz"
      },
      {
        "en": "fish",
        "tk": "balyk"
      },
      {
        "en": "patience",
        "tk": "sabyr"
      },
      {
        "en": "strength",
        "tk": "güýç"
      },
      {
        "en": "respect",
        "tk": "hormat"
      }
    ],
    "ask": [
      "Santiago näme üçin deňze ýeke çykýar?",
      "Balyk bilen göreş nämäni aňladýar?",
      "Manolin oňa nähili täsir edýär?"
    ],
    "pdf": "books/the-old-man-and-the-sea.pdf",
    "pages": 2
  },
  "Pride and Prejudice": {
    "lead": "Elizabet Bennet bilen Mr. Darçiniň gatnaşyklary barada roman.",
    "summary": [
      "Elizabet Bennet we Mr. Darçi ilki biri-birini düşünmeýär: olar bir-birini ulumsyz we guýçly hasaplaýar. Wagtyň geçmegi bilen olar öz garaýyşlarynyň nädogrudygyny görýär.",
      "Kitap 19-njy asyryň iňlis jemgyýetindäki maşgala, toý we gyzyň jemgyýetdäki orny meselesini açyp görkezýär."
    ],
    "points": [
      "Elizabet bilen Darçiniň gatnaşyklary",
      "Ilkinji täsiriň nädogry bolmagy",
      "Jemgyýetde toý we maşgala meselesi",
      "Düşünmek we bagyşlamak"
    ],
    "castLabel": "Baş gahrymanlar",
    "cast": [
      "Elizabet Bennet — baş gahryman",
      "Mr. Darçi — baý we guýçly adam",
      "Jane Bennet — Elizabetiň aýal dogany",
      "Mrs. Bennet — gyzlaryň ejesi"
    ],
    "words": [
      {
        "en": "pride",
        "tk": "buýsanç"
      },
      {
        "en": "prejudice",
        "tk": "öňünden çaklama"
      },
      {
        "en": "marriage",
        "tk": "nika"
      },
      {
        "en": "family",
        "tk": "maşgala"
      },
      {
        "en": "opinion",
        "tk": "pikir"
      }
    ],
    "ask": [
      "Elizabet Darçi barada ilki nämäni pikir edýär?",
      "Gatnaşyklar nähili üýtgäp başlaýar?",
      "Kitapda jemgyýetiň täsiri nähili görkezilýär?"
    ],
    "pdf": "books/pride-and-prejudice.pdf",
    "pages": 2
  },
  "Human Body": {
    "lead": "Adam bedeniniň gurluşy we işleýşi barada suratly düşündiriş.",
    "summary": [
      "Kitap süňkleri, myşsalary, gan aýlanyş ulgamyny, nerw ulgamyny we beýnini düşnükli suratlar bilen düşündirýär.",
      "Her bölümde bedeniň gündelik işleýşi mysallar bilen görkezilýär: dem almak, iýmit siňdirmek, hereket etmek we daş-töwerege jogap bermek."
    ],
    "points": [
      "Süňk we myşsa ulgamy",
      "Ýürek we gan aýlanyşy",
      "Beýni we nerw ulgamy",
      "Iýmit siňdiriş we dem almak"
    ],
    "castLabel": "Esasy temalar",
    "cast": [
      "Süňk ulgamy",
      "Myşsalar",
      "Ýürek we gan",
      "Beýni we nerwler"
    ],
    "words": [
      {
        "en": "heart",
        "tk": "ýürek"
      },
      {
        "en": "brain",
        "tk": "beýni"
      },
      {
        "en": "muscle",
        "tk": "myşsa"
      },
      {
        "en": "blood",
        "tk": "gan"
      },
      {
        "en": "breathing",
        "tk": "dem almak"
      }
    ],
    "ask": [
      "Ýürek nähili işleýär?",
      "Beýni bedene nähili buýruk berýär?",
      "Iýmit siňdirilişi nähili bolýar?"
    ],
    "pdf": "books/human-body.pdf",
    "pages": 2
  },
  "Technology Today": {
    "lead": "Robotlar, emeli intellekt we täze tehnologiýalar barada makalalar.",
    "summary": [
      "Kitap robotlaryň, emeli intellektiň, internetiň we arassa energiýanyň häzirki durmuny suratlar bilen beýan edýär.",
      "Makalalar tehnologiýanyň peýdasyny we çäklendirmelerini deňäp görkezýär, okuwçylara tankydy pikirlenmäge itergi berýär."
    ],
    "points": [
      "Robotlar we önümçilik",
      "Emeli intellekt we onuň çäkleri",
      "Internet we maglumat howpsuzlygy",
      "Arassa energiýa çeşmeleri"
    ],
    "castLabel": "Esasy temalar",
    "cast": [
      "Robotlar",
      "Emeli intellekt",
      "Maglumat howpsuzlygy",
      "Arassa energiýa"
    ],
    "words": [
      {
        "en": "robot",
        "tk": "robot"
      },
      {
        "en": "intelligence",
        "tk": "intellekt"
      },
      {
        "en": "security",
        "tk": "howpsuzlyk"
      },
      {
        "en": "energy",
        "tk": "energiýa"
      },
      {
        "en": "machine",
        "tk": "maşyn"
      }
    ],
    "ask": [
      "Robotlar haýsy işlerde ulanylýar?",
      "Emeli intellektiň haýsy çäkleri bar?",
      "Maglumat howpsuzlygy nämä üçin möhüm?"
    ],
    "pdf": "books/technology-today.pdf",
    "pages": 2
  },
  "1984": {
    "lead": "Gözegçilik astyndaky jemgyýetde hakykaty gözlemek barada roman.",
    "summary": [
      "Winston Smit Ulular diýilýän ulgamyň işgäri, ýöne ol geçmişiň we hakykatyň nähili üýtgedilýändigini görýär. Ol öz pikirlerini gizläp ýazmaga başlaýar.",
      "Kitap azatlyk, dil, ýat we gözegçilik barada gürrüň edýär we her bir adamyň pikirini goramagyň ähmiýetini görkezýär."
    ],
    "points": [
      "Ulular ulgamynyň gözegçiligi",
      "Hakykatyň üýtgedilmegi we dil",
      "Winstonyň gizlin ýazgylary",
      "Azatlyk we şahsy pikiriň manysy"
    ],
    "castLabel": "Baş gahrymanlar",
    "cast": [
      "Winston Smit — ulgamyň işgäri",
      "Juliýa — Winstonyň tanşy",
      "O'Briýen — partiýanyň işgäri",
      "Ulular — ulgam we onuň gözegçiligi"
    ],
    "words": [
      {
        "en": "freedom",
        "tk": "azatlyk"
      },
      {
        "en": "surveillance",
        "tk": "gözegçilik"
      },
      {
        "en": "truth",
        "tk": "hakykat"
      },
      {
        "en": "memory",
        "tk": "ýat"
      },
      {
        "en": "thought",
        "tk": "pikir"
      }
    ],
    "ask": [
      "Ulular nähili gözegçilik edýär?",
      "Winston näme üçin ýazgy ýazýar?",
      "Dil bilen pikir nähili baglanyşykly?"
    ],
    "pdf": "books/1984.pdf",
    "pages": 2
  },
  "Hamlet": {
    "lead": "Ar almak isleýän Daniýa şazadasynyň hekaýasy.",
    "summary": [
      "Daniýa şazadasy Hamlet atasynyň ölümi barada hakykaty bilýär we ondan ar almak hakda oýlanýar. Ol dogry pursaty garaşýar, ýöne her ädim täze şübhe getirýär.",
      "Kitap ar, ynam, ýalan we karar bermek barada gürrüň edýär; okuwçy üçin dil taýdan hem baý çeşme."
    ],
    "points": [
      "Hamletiň şübhesi we oýlanyşygy",
      "Klawdi bilen garşylyk",
      "Ofeliýanyň ykbaly",
      "Ar we dogry karar meselesi"
    ],
    "castLabel": "Baş gahrymanlar",
    "cast": [
      "Hamlet — Daniýa şazadasy",
      "Klawdi — atasynyň dogany",
      "Ofeliýa — Hamletiň söýgülisi",
      "Gertruda — şazadanyň ejesi"
    ],
    "words": [
      {
        "en": "revenge",
        "tk": "ar almak"
      },
      {
        "en": "doubt",
        "tk": "şübhe"
      },
      {
        "en": "truth",
        "tk": "hakykat"
      },
      {
        "en": "guilt",
        "tk": "günä"
      },
      {
        "en": "decision",
        "tk": "karar"
      }
    ],
    "ask": [
      "Hamlet näme üçin dogry pursaty garaşýar?",
      "Ofeliýanyň ykbaly nähili bolýar?",
      "Kitapda ar almak dogrymy?"
    ],
    "pdf": "books/hamlet.pdf",
    "pages": 2
  },
  "Ancient Civilizations": {
    "lead": "Gadymy Müsür, Mesopotamiýa we beýleki irki siwilizasiýalar.",
    "summary": [
      "Kitap piramidalary, ýazuw ulgamyny we gadymy şäherleriň gurluşyny suratlar bilen düşündirýär. Müsür, Mesopotamiýa, Hindi derýasynyň we Hytaýyň irki siwilizasiýalary aýratyn bölümlerde görkezilýär.",
      "Okuwçy gadymy tehnologiýalaryň, söwdanyň we dini ynançlaryň nähili dörändigini öwrenýär."
    ],
    "points": [
      "Nilus we Mesopotamiýa siwilizasiýalary",
      "Piramidalar we ybadathanalar",
      "Ýazuw ulgamynyň döreýşi",
      "Söwda we şäherleriň ösmegi"
    ],
    "castLabel": "Esasy temalar",
    "cast": [
      "Gadymy Müsür",
      "Mesopotamiýa",
      "Hindi derýasy siwilizasiýasy",
      "Gadymy Hytaý"
    ],
    "words": [
      {
        "en": "ancient",
        "tk": "gadymy"
      },
      {
        "en": "civilization",
        "tk": "siwilizasiýa"
      },
      {
        "en": "pyramid",
        "tk": "piramida"
      },
      {
        "en": "trade",
        "tk": "söwda"
      },
      {
        "en": "writing",
        "tk": "ýazuw"
      }
    ],
    "ask": [
      "Iň irki siwilizasiýalar nirelerde döräpdir?",
      "Piramidalar nämä üçin gurlupdyr?",
      "Ýazuw ulgamynyň ösmegi nämäni üýtgetdi?"
    ],
    "pdf": "books/ancient-civilizations.pdf",
    "pages": 2
  },
  "Universe Today": {
    "lead": "Älemiň gurluşy, galaktikalar we kosmos gözlegleri.",
    "summary": [
      "Kitap älemiň gurluşyny, galaktikalary, ýyldyzlaryň ömrüni we gara deşikleriň tebigatyny düşündirýär.",
      "Teleskoplaryň beren maglumatlary we geljekdäki kosmos missiýalary barada gysga makalalar hem bar."
    ],
    "points": [
      "Älemiň giňelmegi we gurluşy",
      "Galaktikalar we ýyldyzlar",
      "Gara deşikler",
      "Teleskoplar we geljekdäki missiýalar"
    ],
    "castLabel": "Esasy temalar",
    "cast": [
      "Älemiň gurluşy",
      "Galaktikalar",
      "Gara deşikler",
      "Teleskoplar"
    ],
    "words": [
      {
        "en": "universe",
        "tk": "älem"
      },
      {
        "en": "galaxy",
        "tk": "galaktika"
      },
      {
        "en": "black hole",
        "tk": "gara deşik"
      },
      {
        "en": "telescope",
        "tk": "teleskop"
      },
      {
        "en": "expansion",
        "tk": "giňelmek"
      }
    ],
    "ask": [
      "Älem nähili gurluşly?",
      "Gara deşik nähili döreýär?",
      "Teleskoplaryň kömegi bilen nämäni bildik?"
    ],
    "pdf": "books/universe-today.pdf",
    "pages": 2
  }
};
