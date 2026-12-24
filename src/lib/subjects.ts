// Bilingual subject catalogue — revision supplied by school leadership.
// [name, anasoma (sw), uwezo (sw), studies (en), skills (en)]
export interface SubjectInfo {
  name: string;
  anasoma: string;
  uwezo: string;
  studies: string;
  skills: string;
}

export const SUBJECTS: Record<string, SubjectInfo> = {
  math: {
    name: "Hisabati / Mathematics",
    anasoma: "Namba, aljebra, jiometri, trigonometria, takwimu na uwezekano.",
    uwezo: "Kufikiri kimantiki, kutatua matatizo, na kufanya makadirio sahihi katika maisha na kazi.",
    studies: "Numbers, algebra, geometry, trigonometry, statistics and probability.",
    skills: "Logical thinking, problem solving and accurate calculation in daily life and work.",
  },
  kisw: {
    name: "Kiswahili",
    anasoma: "Sarufi, fasihi, uandishi, ufahamu na mazungumzo.",
    uwezo: "Kuwasiliana kwa ufasaha, kuchambua kazi za fasihi, kujiamini kuzungumza na kuthamini utamaduni.",
    studies: "Grammar, literature, writing, comprehension and speaking.",
    skills: "Fluent communication, literary analysis, confidence in speaking and appreciation of culture.",
  },
  eng: {
    name: "Kiingereza / English",
    anasoma: "Kusoma, kuandika, kusikiliza, kuzungumza, sarufi na msamiati.",
    uwezo: "Kuwasiliana kitaifa na kimataifa, kuelewa masomo mengine na kusoma maelekezo ya kitaalamu.",
    studies: "Reading, writing, listening, speaking, grammar and vocabulary.",
    skills: "National and international communication, understanding other subjects and reading technical instructions.",
  },
  geo: {
    name: "Jiografia / Geography",
    anasoma: "Dunia na mazingira, hali ya hewa, ramani, rasilimali, idadi ya watu na shughuli za kiuchumi.",
    uwezo: "Kusoma ramani, kuelewa mazingira, kutunza rasilimali na kuchambua takwimu.",
    studies: "The Earth and environment, climate, maps, resources, population and economic activities.",
    skills: "Map reading, environmental awareness, resource conservation and data analysis.",
  },
  biz: {
    name: "Business Studies",
    anasoma: "Misingi ya biashara, ujasiriamali, fedha, masoko, utunzaji wa kumbukumbu na huduma kwa wateja.",
    uwezo: "Kubuni na kusimamia biashara ndogo, kutumia fedha vizuri na kujiajiri.",
    studies: "Basics of business, entrepreneurship, money, marketing, record keeping and customer care.",
    skills: "Starting and running a small business, managing money and self-employment.",
  },
  hist: {
    name: "Historia ya Tanzania na Maadili",
    anasoma: "Historia ya nchi, urithi, uraia, haki na wajibu, na maadili mema.",
    uwezo: "Uzalendo, uwajibikaji, heshima, uadilifu na kuelewa nafasi yake katika jamii.",
    studies: "National history, heritage, citizenship, rights and duties, and good values.",
    skills: "Patriotism, responsibility, respect, integrity and understanding one’s role in society.",
  },
  phy: {
    name: "Fizikia / Physics",
    anasoma: "Vipimo, mwendo, nguvu, nishati, joto, mwanga, sauti, umeme na sumaku.",
    uwezo: "Kuelewa jinsi vitu vinavyofanya kazi, kufanya majaribio na msingi wa uhandisi na teknolojia.",
    studies: "Measurement, motion, force, energy, heat, light, sound, electricity and magnetism.",
    skills: "Understanding how things work, experimenting and a foundation for engineering and technology.",
  },
  chem: {
    name: "Kemia / Chemistry",
    anasoma: "Maada, atomu, mchanganyiko, mmenyuko wa kikemikali, asidi na besi, na usalama wa maabara.",
    uwezo: "Kufanya majaribio kwa uangalifu; msingi wa afya, famasia, kilimo na viwanda.",
    studies: "Matter, atoms, mixtures, chemical reactions, acids and bases, and laboratory safety.",
    skills: "Careful experimentation; a foundation for health, pharmacy, agriculture and industry.",
  },
  bio: {
    name: "Biolojia / Biology",
    anasoma: "Viumbe hai, seli, mwili wa binadamu, lishe, magonjwa, uzazi, urithi na ikolojia.",
    uwezo: "Kutunza afya na mazingira; msingi wa udaktari, uuguzi na kilimo.",
    studies: "Living things, cells, the human body, nutrition, disease, reproduction, genetics and ecology.",
    skills: "Caring for health and the environment; a foundation for medicine, nursing and agriculture.",
  },
  es: {
    name: "Engineering Science",
    anasoma: "Sayansi inayotumika katika uhandisi: nguvu, mwendo, nishati, mashine, joto, umeme na tabia za vifaa.",
    uwezo: "Kutumia sayansi kutatua matatizo halisi ya kiufundi.",
    studies: "Applied science for engineering: forces, motion, energy, machines, heat, electricity and material properties.",
    skills: "Using science to solve real technical problems.",
  },
  td: {
    name: "Technical Drawing",
    anasoma: "Matumizi ya vifaa vya kuchora, mistari, jiometri, mionekano ya vitu, vipimo na michoro ya 3D.",
    uwezo: "Kusoma na kuchora michoro ya kihandisi kwa usahihi na kuona umbo la kitu akilini.",
    studies: "Drawing instruments, lines, geometry, object views, dimensioning and 3D drawing.",
    skills: "Reading and producing accurate engineering drawings and visualising shapes.",
  },
  cad: {
    name: "Computer Application with CAD",
    anasoma: "Matumizi ya kompyuta, programu za ofisi, intaneti na uchoraji kwa kompyuta (CAD).",
    uwezo: "Kuandaa nyaraka na michoro ya kidijitali inayohitajika kazini.",
    studies: "Computer use, office software, the internet and Computer-Aided Design (CAD).",
    skills: "Preparing the digital documents and drawings needed at work.",
  },
  life: {
    name: "Life Skills",
    anasoma: "Kujitambua, mawasiliano, kufanya maamuzi, kudhibiti hisia, afya na kufanya kazi kwa ushirikiano.",
    uwezo: "Kujiamini, kuepuka shinikizo hatarishi, kutatua migogoro na kuwa tayari kwa maisha ya kazi.",
    studies: "Self-awareness, communication, decision making, managing emotions, health and teamwork.",
    skills: "Confidence, resisting harmful pressure, resolving conflict and readiness for working life.",
  },
  elec: {
    name: "Electrical Installation (Fani)",
    anasoma:
      "Usalama wa umeme, kusoma michoro, kufunga nyaya, taa, soketi, swichi na vifaa vya ulinzi, kupima na kurekebisha hitilafu.",
    uwezo:
      "Kufunga na kukagua mifumo ya umeme majumbani kwa usalama, chini ya taratibu za kitaaluma; msingi wa ajira au masomo ya uhandisi umeme.",
    studies:
      "Electrical safety, reading diagrams, wiring, lights, sockets, switches, protective devices, testing and fault finding.",
    skills:
      "Installing and checking domestic electrical systems safely under professional rules; a path to work or electrical engineering studies.",
  },
  rep: {
    name: "Electronics Repair (Fani)",
    anasoma:
      "Vipengele vya elektroniki, saketi, kuchomelea (soldering), vifaa vya kupimia na matengenezo ya vifaa kama redio, TV na chaja.",
    uwezo: "Kugundua hitilafu, kutengeneza vifaa na kujiajiri kama fundi.",
    studies:
      "Electronic components, circuits, soldering, test instruments and repair of devices such as radios, TVs and chargers.",
    skills: "Diagnosing faults, repairing devices and self-employment as a technician.",
  },
  prog: {
    name: "Computer Programming (Fani)",
    anasoma: "Algorithm, lugha za kompyuta, kutengeneza tovuti na programu, hifadhidata na kusahihisha makosa.",
    uwezo: "Kufikiri hatua kwa hatua, ubunifu na kutengeneza mifumo inayotatua matatizo ya jamii.",
    studies: "Algorithms, programming languages, website and application development, databases and debugging.",
    skills: "Step-by-step thinking, creativity and building systems that solve community problems.",
  },
  mas: {
    name: "Masonry and Bricklaying (Fani)",
    anasoma:
      "Vifaa vya ujenzi, kuchanganya saruji, kupanga tofali, kujenga kuta, kupiga plasta, kusoma michoro na usalama kazini.",
    uwezo: "Kujenga kwa vipimo sahihi, kukadiria vifaa na kujiajiri katika ujenzi.",
    studies: "Building materials, mortar mixing, bricklaying, walls, plastering, reading drawings and site safety.",
    skills: "Building accurately, estimating materials and self-employment in construction.",
  },
};

export interface SubjectGroup {
  title: string;
  keys: string[];
}

export interface StreamGroup {
  title: string;
  groups: SubjectGroup[];
}

export const STREAMS: StreamGroup[] = [
  {
    title: "Elimu ya Jumla / General Education",
    groups: [
      {
        title: "Masomo ya lazima / Compulsory",
        keys: ["math", "kisw", "eng", "geo", "biz", "hist"],
      },
      {
        title: "Masomo ya kuchagua / Optional",
        keys: ["phy", "chem", "bio"],
      },
    ],
  },
  {
    title: "Elimu ya Ufundi / Technical (Vocational) Education",
    groups: [
      {
        title: "Masomo ya lazima / Compulsory",
        keys: ["math", "biz", "eng", "es", "hist", "td", "cad", "life"],
      },
      {
        title: "Masomo ya kuchagua / Optional",
        keys: ["elec", "rep", "prog", "mas"],
      },
    ],
  },
];

export const VOCATIONAL_NOTE = {
  sw: "Masomo ya fani: Mwanafunzi hupata Cheti cha Kidato cha Nne (CSEE) kutoka NECTA na cheti cha ufundi stadi NVA Level III, akifaulu tathmini husika.",
  en: "Vocational subjects: Students earn the NECTA Form Four certificate (CSEE) and the National Vocational Award (NVA) Level III, on passing the relevant assessments.",
};
