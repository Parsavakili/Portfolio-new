// ============================================================================
// IMAGE CONFIGURATION — DROP YOUR PHOTOS INTO /public/images/
// ============================================================================
// Place your image files in `/public/images/` using the exact filenames below
// (or update any path here). Every image slot updates automatically with full
// aspect-ratio locking, hover zoom, and fullscreen lightbox support.
// ============================================================================

export const IMAGES = {
  // [IMAGE SLOT 1] Professional portrait photo of Parsa Vakili (recommended 4:5 or 1:1)
  profile: '/assets/aistudio/IMG_1194_781e42ab.jpeg',

  // [IMAGE SLOTS 2A, 2B & 2C] MiniCCS USB-to-CAN Adapter
  miniccs3d: '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
  miniccsPcbTop: '/assets/aistudio/image.png_760629ab.jpeg',
  miniccsPcbBottom: '/assets/aistudio/image.png__2__4bac2a0f.jpeg',

  // [IMAGE SLOTS 3A & 3B] Automotive Digital Instrument Cluster (CROUSE PJS Co.)
  instrumentCluster: '/assets/aistudio/instrument-cluster-bench.jpg',
  instrumentClusterVideo: '/assets/aistudio/instrument-cluster-demo.mp4',

  // [IMAGE SLOTS 4A–E] Magma Music Agent Offline Windows Voice Assistant
  magmaLaptop: '/assets/aistudio/20261016_011056_bcce7308.jpg',
  magmaDemoVideo: '/assets/aistudio/magma-music-agent-demo.mp4',
  magmaControl: '/assets/aistudio/InShot_20261016_020348250_4__81440d64.jpg',
  magmaSettings: '/assets/aistudio/InShot_20261016_020348250_1__fe8cb4e9.jpg',
  magmaVoice: '/assets/aistudio/InShot_20261016_020348250_2__e640af1c.jpg',

  // [IMAGE SLOTS 5A & 5B] Smart Line Follower Robot & 13th Harekat Festival
  robotHardware: '/assets/aistudio/robot-hardware-cropped.jpg',
  harekatFestival: '/assets/aistudio/robot-bluetooth-test-cropped.jpg',

  // [IMAGE SLOT 6] Real-Time Face Recognition System
  faceRecognition: '/assets/aistudio/face-recognition-cropped.jpg',

  // [IMAGE SLOT 7] Modular Classroom Stereo Microphone Hardware
  firstMicPrototype: '/assets/aistudio/AISelect_20261206_020403_LinkedIn_e054c054.jpg',

  // [IMAGE SLOTS 8 & 9] Workshops & Technical Teaching Posters
  altiumWorkshopPoster: '/assets/aistudio/altium-workshop-cropped.jpg',
  circuitsWorkshopPoster: '/assets/aistudio/AISelect_20261206_020350_LinkedIn_b783e76f.jpg',

  // [IMAGE SLOTS 10A–E] Licenses, Certifications & Honors Previews
  certCanStm32: '/images/cert-can-stm32.jpg',
  certAltium: '/images/cert-altium.jpg',
  certArduino: '/images/cert-arduino.jpg',
  certIcpc: '/images/cert-icpc.jpg',
  certQbronze: '/images/cert-qbronze.jpg',

  // [IMAGE SLOT 11] CROUSE PJS Co. Logo (Optional for Testimonial)
  crouseLogo: '/images/crouse-logo.png',
} as const;

export type BlueprintKind =
  | 'profile'
  | 'pcb'
  | 'prototype'
  | 'cluster'
  | 'voice'
  | 'robot'
  | 'festival'
  | 'vision'
  | 'audio'
  | 'workshop-altium'
  | 'workshop-circuits'
  | 'certificate'
  | 'logo';

export interface ImageAsset {
  src: string;
  alt: string;
  caption: string;
  slotLabel: string;
  blueprint: BlueprintKind;
  label?: string;
  mediaType?: 'image' | 'video';
  poster?: string;
  fit?: 'cover' | 'contain';
  bgClass?: string;
}

export const PROFILE = {
  name: 'Parsa Vakili',
  shortMark: 'PV',
  headline:
    'Embedded Systems & Hardware Developer | Automotive Electronics (CAN / STM32) • PCB Design (Altium) • Bare-Metal C/C++',
  bio: 'Electrical & Electronics Engineering undergraduate at Iran University of Science and Technology (IUST) and former Infotainment R&D engineer at CROUSE PJS Co. I design and bring up end-to-end hardware and embedded systems—from schematics, 2-layer/multi-layer DFM PCBs, and industrial protection circuits to bare-metal ARM/STM32 firmware, CAN bus diagnostics, and offline AI/software tools.',
  location: 'Tehran, Iran',
  website: 'https://parsavakili.ir',
  websiteDisplay: 'parsavakili.ir',
  email: 'parsa.vakili84@gmail.com',
  phone: '+989144020676',
  phoneDisplay: '+98 914 402 0676',
  linkedin: 'https://www.linkedin.com/in/parsa-vakili-4254a3289',
  // Update with your actual GitHub profile URL when ready
  github: 'https://github.com/parsavakili',
  githubDisplay: 'github.com/parsavakili',
  telegram: 'https://t.me/parsavakili',
  telegramDisplay: '@parsavakili',
  instagram: 'https://instagram.com/digitalparsa',
  instagramDisplay: '@digitalparsa',
  cvUrl: '/Parsa_Vakili_Resume.pdf',
  cvFilename: 'Parsa_Vakili_Resume.pdf',
  emailJs: {
    publicKey: '0hdGdsW9YngoOZgo2',
    serviceId: 'service_a1tr3ed',
    templateId: 'template_hd613gm',
  },
  profileImage: {
    src: IMAGES.profile,
    alt: 'Parsa Vakili — Embedded Systems & Hardware Developer portrait',
    caption: 'Parsa Vakili — Tehran, Iran',
    slotLabel: 'IMAGE SLOT 1 · /assets/aistudio/IMG_1194_781e42ab.jpeg',
    blueprint: 'profile' as BlueprintKind,
  },
};

export interface HeroKpi {
  metric: string;
  title: string;
  detail: string;
}

export const HERO_KPIS: HeroKpi[] = [
  {
    metric: '3.5+ Years',
    title: 'Teaching Assistant at IUST',
    detail: '7 core undergraduate Electrical Engineering & CS courses',
  },
  {
    metric: 'CROUSE PJS Co.',
    title: 'Automotive Infotainment R&D',
    detail: 'CAN bus diagnostics, STM32 clusters, and hardware validation',
  },
  {
    metric: 'End-to-End',
    title: 'Full Hardware Bring-Up Flow',
    detail: 'Schematic → PCB → Bare-Metal Firmware → Bench Validation',
  },
];

export type ProjectCategory =
  | 'All'
  | 'Hardware & Automotive'
  | 'Embedded & Robotics'
  | 'Software & AI';

export interface ProjectHighlight {
  label?: string;
  text: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  organization: string;
  category: Exclude<ProjectCategory, 'All'>;
  tagline: string;
  highlights: ProjectHighlight[];
  techStack: string[];
  images: ImageAsset[];
  featured?: boolean;
}

export const PROJECT_CATEGORIES: ProjectCategory[] = [
  'All',
  'Hardware & Automotive',
  'Embedded & Robotics',
  'Software & AI',
];

export const PROJECTS: ProjectItem[] = [
  {
    id: 'miniccs',
    title: 'MiniCCS — Industrial Pocket-Sized USB-to-CAN Adapter & Diagnostic Interface',
    organization: 'CROUSE PJS Co.',
    category: 'Hardware & Automotive',
    featured: true,
    tagline:
      'Full CAN bus diagnostics packed into a thumb-drive form factor for laptops and OTG smartphones.',
    highlights: [
      {
        label: 'Full Bi-directional CAN',
        text: 'Active bus monitoring, raw packet sniffing, precise frame injection, and ECU simulation.',
      },
      {
        label: 'Dual-PHY Support',
        text: 'Integrated hardware transceivers for both High-Speed CAN and Fault-Tolerant Low-Speed CAN.',
      },
      {
        label: 'Industrial-Grade Protection',
        text: 'TVS diodes for ESD suppression and high-power 1206 termination resistors to survive electrical transients and short-to-battery faults.',
      },
      {
        label: 'DFM & Reliability',
        text: '2-layer PCB stackup in Altium Designer optimized for high-yield domestic fabrication with solid ground planes (STM32F103 / Geehy F103 architecture, CH340 USB-to-serial).',
      },
      {
        label: 'Bare-Metal Firmware',
        text: 'Low-latency register-level UART drivers with circular ring buffers and a deterministic periodic scheduler for drift-free frame transmission.',
      },
      {
        label: 'End-to-End Execution',
        text: 'Initial schematics, PCB layout, board bring-up, debugging, and bench validation.',
      },
    ],
    techStack: [
      'STM32',
      'Altium Designer',
      'CAN Bus',
      'Bare-Metal C',
      'PCB Layout',
      'DFM',
      'UART',
    ],
    images: [
      {
        src: IMAGES.miniccs3d,
        label: '3D PCB Render',
        alt: 'MiniCCS V.1 3D Altium Designer PCB render with USB-A connector, STM32 MCU, and 4-pin CAN terminal block',
        caption: 'MiniCCS V.1 — 3D Altium PCB assembly view (USB-A, STM32 MCU, status LEDs & CAN terminal block)',
        slotLabel: 'SLOT 2A · MiniCCS 3D PCB Render',
        blueprint: 'prototype',
        fit: 'contain',
        bgClass: 'bg-[#ECEEF1]',
      },
      {
        src: IMAGES.miniccsPcbTop,
        label: 'Top Layer Layout',
        alt: 'MiniCCS V.1 top-side Altium Designer PCB layout showing rotated STM32, SWD pads, CANRES jumper, and CROUSE silkscreen',
        caption: 'MiniCCS V.1 — Top layer PCB layout (STM32, SWD debug header, BOOT0, CANRES & DO-214AC protection)',
        slotLabel: 'SLOT 2B · MiniCCS Top Layer Layout',
        blueprint: 'pcb',
        fit: 'contain',
        bgClass: 'bg-[#ECEEF1]',
      },
      {
        src: IMAGES.miniccsPcbBottom,
        label: 'Bottom Layer Layout',
        alt: 'MiniCCS V.1 bottom-side Altium Designer PCB layout showing CAN transceiver, power inductor, termination resistor, and ESD protection',
        caption: 'MiniCCS V.1 — Bottom layer PCB layout (U2 CAN transceiver, RCAN termination, L1 inductor & CAN ESD diodes)',
        slotLabel: 'SLOT 2C · MiniCCS Bottom Layer Layout',
        blueprint: 'pcb',
        fit: 'contain',
        bgClass: 'bg-[#ECEEF1]',
      },
    ],
  },
  {
    id: 'instrument-cluster',
    title: 'Automotive Digital Instrument Cluster',
    organization: 'CROUSE PJS Co. — Infotainment BU',
    category: 'Hardware & Automotive',
    featured: true,
    tagline:
      'ARM microcontroller-based vehicle instrument cluster integrating CAN networks and real-time LCD graphics.',
    highlights: [
      {
        text: 'Programmed ARM (STM32) microcontrollers to interface with vehicle CAN networks and drive LCD displays using TouchGFX.',
      },
      {
        text: 'Simulated, verified, and tested CAN messaging and diagnostics workflows using Vector CANoe and Simulink.',
      },
    ],
    techStack: [
      'ARM / STM32',
      'Vector CANoe',
      'TouchGFX',
      'CAN Bus',
      'Embedded C',
      'Simulink',
    ],
    images: [
      {
        src: IMAGES.instrumentCluster,
        label: 'Bench Test Setup',
        alt: 'Automotive instrument cluster illuminated on the CROUSE R&D test bench alongside STM32F103, ST-LINK V2, custom CAN interface board, and Vector CANoe simulation panel',
        caption: 'CROUSE R&D Test Bench — Illuminated automotive instrument cluster driven via STM32F103, custom CAN transceiver jig & Vector CANoe',
        slotLabel: 'SLOT 3A · Instrument Cluster Bench Setup',
        blueprint: 'cluster',
        fit: 'cover',
      },
      {
        src: IMAGES.instrumentClusterVideo,
        label: 'Live Demo Video',
        mediaType: 'video',
        poster: IMAGES.instrumentCluster,
        alt: 'Live CROUSE R&D bench demonstration controlling automotive instrument cluster gauges, telltale LEDs, and LCD over CAN bus',
        caption: 'Live CAN Bus Bench Demo — STM32F103 + custom transceiver board controlling cluster telltales, gauges & LCD states from Vector CANoe',
        slotLabel: 'SLOT 3B · Instrument Cluster Live CAN Demo',
        blueprint: 'cluster',
        fit: 'contain',
        bgClass: 'bg-[#060911]',
      },
    ],
  },
  {
    id: 'magma-agent',
    title: 'Magma Agent — Completely Offline Windows Voice Assistant',
    organization: 'Personal Project — magma.co',
    category: 'Software & AI',
    tagline:
      'Lightweight, privacy-first offline Siri-like voice assistant for Windows laptops.',
    highlights: [
      {
        text: 'Wake-word activation ("Magma") for hands-free media and volume control (play, pause, skip tracks, volume up/down) without switching windows or needing internet access.',
      },
      {
        text: 'Includes configurable speaker verification threshold, wake-window timer, audio input selection, and real-time activity logs packaged into a compact Windows installer.',
      },
    ],
    techStack: [
      'Python',
      'Offline Speech Processing',
      'Windows Desktop App',
      'Voice UI',
    ],
    images: [
      {
        src: IMAGES.magmaLaptop,
        label: 'Desktop Overview',
        alt: 'Magma Music Agent running on a Windows laptop showing the Control tab and voice command guide',
        caption: 'Magma Music Agent — Running live on Windows desktop (wake-word "magma" hands-free controller)',
        slotLabel: 'SLOT 4A · Magma Music Agent Laptop View',
        blueprint: 'voice',
        fit: 'contain',
        bgClass: 'bg-[#080d18]',
      },
      {
        src: IMAGES.magmaDemoVideo,
        label: 'Live Demo Video',
        mediaType: 'video',
        poster: IMAGES.magmaControl,
        alt: 'Magma Music Agent live voice-command demonstration video',
        caption: 'Magma Music Agent — Live hands-free voice demo (play, next, previous, volume 50 & stop)',
        slotLabel: 'SLOT 4B · Magma Music Agent Demo Video',
        blueprint: 'voice',
        fit: 'contain',
        bgClass: 'bg-[#060911]',
      },
      {
        src: IMAGES.magmaControl,
        label: 'Control Tab',
        alt: 'Magma Music Agent Control tab showing Start/Stop controls, voice command reference, and Hide to tray',
        caption: 'Magma Music Agent — Control panel with Start/Stop engine, command cheatsheet & system tray mode',
        slotLabel: 'SLOT 4C · Magma Music Agent Control UI',
        blueprint: 'voice',
        fit: 'contain',
        bgClass: 'bg-[#080d18]',
      },
      {
        src: IMAGES.magmaSettings,
        label: 'Settings Tab',
        alt: 'Magma Music Agent Settings tab with speaker threshold, awake window, volume step, and microphone selection',
        caption: 'Magma Music Agent — Settings panel (speaker verification threshold, awake window & audio input)',
        slotLabel: 'SLOT 4D · Magma Music Agent Settings UI',
        blueprint: 'voice',
        fit: 'contain',
        bgClass: 'bg-[#080d18]',
      },
      {
        src: IMAGES.magmaVoice,
        label: 'Voice Profile',
        alt: 'Magma Music Agent Voice profile tab for recording and managing speaker verification',
        caption: 'Magma Music Agent — Voice profile enrollment for private speaker verification',
        slotLabel: 'SLOT 4E · Magma Music Agent Voice Profile UI',
        blueprint: 'voice',
        fit: 'contain',
        bgClass: 'bg-[#080d18]',
      },
    ],
  },
  {
    id: 'line-follower-robot',
    title: 'Smart Line Follower Robot with PID Control & Obstacle Avoidance',
    organization: 'Featured at 13th IUST Harekat Festival',
    category: 'Embedded & Robotics',
    tagline:
      'Autonomous microcontroller robot selected for showcase at the 13th Annual Harekat University Festival at IUST.',
    highlights: [
      {
        text: 'Implemented closed-loop PID control for smooth line tracking, ultrasonic obstacle avoidance, and dynamic real-time speed tuning via Bluetooth.',
      },
      {
        text: 'Resolved real-world hardware constraints including power management mismatch (running 12V motors on an 8.2V battery source) and Bluetooth terminal protocol debugging.',
      },
    ],
    techStack: [
      'Arduino Mega',
      'PID Control',
      'C/C++',
      'Bluetooth',
      'Ultrasonic Sensors',
      'Power Management',
    ],
    images: [
      {
        src: IMAGES.robotHardware,
        label: 'Hardware Chassis',
        alt: 'Smart Line Follower Robot chassis featuring Arduino Mega 2560, ultrasonic sensor, and IR sensor array at the IUST Harekat Festival',
        caption: 'Smart Line Follower Robot — Arduino Mega 2560, IR sensor array & ultrasonic module at the 13th Harekat Festival',
        slotLabel: 'SLOT 5A · Line Follower Hardware Chassis',
        blueprint: 'robot',
        fit: 'contain',
        bgClass: 'bg-[#0b101b]',
      },
      {
        src: IMAGES.harekatFestival,
        label: 'Bluetooth & Obstacle Test',
        alt: 'Testing the Smart Line Follower Robot with smartphone Bluetooth Serial Terminal commands and obstacle detection',
        caption: 'Live Bluetooth Serial Terminal control, speed tuning & ultrasonic obstacle avoidance bench test',
        slotLabel: 'SLOT 5B · Bluetooth & Obstacle Avoidance Test',
        blueprint: 'festival',
        fit: 'contain',
        bgClass: 'bg-[#0b101b]',
      },
    ],
  },
  {
    id: 'face-recognition',
    title: 'Real-Time Face Recognition System',
    organization: 'Computer Vision Project',
    category: 'Software & AI',
    tagline:
      'Live webcam detection, recognition, and on-the-fly face registration with automated image quality filtering.',
    highlights: [
      {
        text: 'Detects and matches faces in real time against stored encodings using OpenCV and face_recognition.',
      },
      {
        text: 'Automatically registers unknown faces on the fly with a sharpness detection filter to reject blurry frames and frame-downscaling optimization for real-time performance.',
      },
    ],
    techStack: ['Python', 'OpenCV', 'Computer Vision', 'Machine Learning'],
    images: [
      {
        src: IMAGES.faceRecognition,
        label: 'Live Detection Demo',
        alt: 'Real-Time Face Recognition System running in OpenCV and VS Code detecting multiple faces with bounding boxes and labels',
        caption: 'Real-Time Face Recognition — Multi-face OpenCV live detection, encoding match & known_faces registry',
        slotLabel: 'SLOT 6 · Real-Time Face Recognition Demo',
        blueprint: 'vision',
        fit: 'contain',
        bgClass: 'bg-black',
      },
    ],
  },
  {
    id: 'classroom-microphone',
    title: 'Modular Classroom Stereo Microphone Hardware (50+ Units Produced)',
    organization: 'First Hardware Product — 10th Grade',
    category: 'Embedded & Robotics',
    tagline:
      'Rugged, repairable dual-microphone stereo hardware built to solve online classroom audio failures during COVID-19.',
    highlights: [
      {
        text: 'Identified failure modes in fragile wired lapel microphones (cable tearing, low mono audio, non-replaceable parts) and engineered a durable stereo dual-mic box with an amplifier module and replaceable 3.5mm AUX jack.',
      },
      {
        text: 'Fulfilled an initial 50-unit order for Allameh Jafari (Sampad) High School, expanding organically to neighboring schools and teachers.',
      },
    ],
    techStack: [
      'Analog Audio',
      'Hardware Prototyping',
      'Product Design',
      'Soldering & Assembly',
    ],
    images: [
      {
        src: IMAGES.firstMicPrototype,
        label: 'Stereo Mic & 3.5mm Jack',
        alt: 'Modular Classroom Stereo Microphone enclosure showing power switch on the left and replaceable 3.5mm AUX jack on the right',
        caption: 'Modular Classroom Stereo Microphone — Compact enclosure with power switch & replaceable 3.5mm AUX jack (50+ units produced)',
        slotLabel: 'SLOT 7 · Modular Classroom Stereo Microphone',
        blueprint: 'audio',
        fit: 'cover',
      },
    ],
  },
];

export interface TaCourse {
  course: string;
  period: string;
  instructor: string;
}

export interface ExperienceItem {
  id: string;
  company: string;
  role: string;
  duration: string;
  location: string;
  summaryPoints: string[];
  taCourses?: TaCourse[];
  tags: string[];
}

export const EXPERIENCES: ExperienceItem[] = [
  {
    id: 'crouse-rd',
    company: 'CROUSE PJS Co.',
    role: 'Infotainment R&D (Infotainment BU System Team)',
    duration: 'Jul 2026 – Oct 2026 (4 mos)',
    location: 'Tehran, Iran',
    summaryPoints: [
      'Designing electronic circuits and hardware architecture for automotive multimedia and infotainment systems.',
      'Developing and integrating digital systems, ARM/STM32 microcontrollers, and FPGA-based solutions for smart displays and vehicle control panels.',
      'Designing and validating CAN bus interfaces (MiniCCS) and digital instrument cluster systems using Altium Designer, Vector CANoe, TouchGFX, and Bare-Metal Embedded C.',
    ],
    tags: ['STM32', 'Altium Designer', 'CAN Bus', 'Vector CANoe', 'TouchGFX', 'FPGA'],
  },
  {
    id: 'crouse-maint',
    company: 'CROUSE PJS Co.',
    role: 'Technical & Maintenance Dept',
    duration: 'Jun 2026 (1 mo)',
    location: 'Tehran, Iran',
    summaryPoints: [
      'Designed, troubleshot, and maintained advanced electronic circuits and industrial control boards.',
      'Programmed and configured complex digital systems.',
      'Performed component-level hardware repairs, specializing in FPGAs, micro-soldering, and advanced Integrated Circuits (ICs).',
    ],
    tags: ['Component-Level Repair', 'FPGAs', 'Micro Soldering', 'Industrial Control Boards'],
  },
  {
    id: 'metable',
    company: 'Metable',
    role: 'Electronic Engineer',
    duration: 'Apr 2025 – Aug 2026 (1 yr 5 mos)',
    location: 'Tehran, Iran',
    summaryPoints: [
      'Printed Circuit Board (PCB) design, microcontroller systems development, and embedded hardware engineering.',
    ],
    tags: ['PCB Design', 'Microcontrollers', 'Embedded Hardware'],
  },
  {
    id: 'iust-ta',
    company: 'Iran University of Science and Technology (IUST)',
    role: 'Teaching Assistant',
    duration: 'Jan 2023 – Sep 2026 (3 yrs 9 mos)',
    location: 'Tehran, Iran',
    summaryPoints: [
      'Served as Teaching Assistant across 7 undergraduate electrical engineering and computer science courses—handling assignment design, problem-solving sessions, grading, and Quera course management:',
    ],
    taCourses: [
      {
        course: 'Electronic Circuits II',
        period: 'Sep 2025 – Sep 2026',
        instructor: 'Dr. Aboozar Ghaffari',
      },
      {
        course: 'Electromagnetism',
        period: 'Sep 2025 – Aug 2026',
        instructor: 'Dr. A. Nooramin',
      },
      {
        course: 'Circuits Design',
        period: 'Feb 2025 – Aug 2026',
        instructor: 'Dr. Aref Eskandari & Dr. Abdolali',
      },
      {
        course: 'Advanced Programming / Python',
        period: 'Jan 2025 – Aug 2026',
        instructor: 'M.A. Davoodabadi',
      },
      {
        course: 'Mathematics',
        period: 'Jan 2024 – Aug 2026',
        instructor: 'H. Fallah',
      },
      {
        course: 'Basic Programming (Python)',
        period: 'Jan 2024 – Oct 2025',
        instructor: 'M.A. Davoodabadi',
      },
      {
        course: 'C++ Programming Language',
        period: 'Jan 2023 – Aug 2026',
        instructor: 'Dr. Rafiei',
      },
    ],
    tags: ['7 Core Courses', 'Quera Management', 'Mentorship', 'Circuits & Programming'],
  },
  {
    id: 'fardamaan',
    company: 'FardAmaan',
    role: 'Back-End Developer',
    duration: 'Jan 2024 – Jan 2025 (1 yr 1 mo)',
    location: 'Full-time',
    summaryPoints: [
      'Back-end web development, API architecture, and server-side operations using Python, Django, and Django REST Framework (DRF).',
      'Designed relational database schemas and RESTful service endpoints supporting reliable data flow between connected devices and web clients.',
    ],
    tags: ['Python', 'Django', 'DRF', 'API Architecture', 'SQL'],
  },
];

export interface WorkshopItem {
  id: string;
  title: string;
  role: string;
  host: string;
  format: string;
  description: string;
  image: ImageAsset;
}

export const WORKSHOPS: WorkshopItem[] = [
  {
    id: 'altium-workshop',
    title: 'Altium Designer Zero-to-Hero Online Workshop',
    role: 'Instructor',
    host: 'Electrical Engineering Scientific Association, IUST',
    format: '4.5 hours across 3 sessions · Official bilingual certificates issued',
    description:
      'Hands-on PCB engineering workshop guiding students from schematic capture and footprint verification through 2-layer routing, design rule checks, and fabrication-ready Gerber exports.',
    image: {
      src: IMAGES.altiumWorkshopPoster,
      label: 'Workshop Poster',
      alt: 'Altium Designer Zero-to-Hero Online Workshop poster — Instructor: Parsa Vakili, IUST EE Scientific Association',
      caption: 'Altium Designer Zero-to-Hero Online Workshop — Electrical Engineering Scientific Association, IUST',
      slotLabel: 'SLOT 8 · Altium Designer Workshop Poster',
      blueprint: 'workshop-altium',
      fit: 'contain',
      bgClass: 'bg-[#010c3f]',
    },
  },
  {
    id: 'circuits-workshop',
    title: 'Electrical Circuits I Review & Problem-Solving Workshop',
    role: 'Instructor',
    host: 'Electrical Engineering Scientific Association, IUST',
    format: '3-hour open-access workshop · Published lecture notes & recorded videos',
    description:
      'Intensive exam-preparation and problem-solving review covering network theorems, nodal/mesh analysis, transient RC/RL circuits, and systematic circuit simplification techniques.',
    image: {
      src: IMAGES.circuitsWorkshopPoster,
      label: 'Workshop Poster',
      alt: 'Electrical Circuits I Review & Problem-Solving Workshop poster — Instructor: Parsa Vakili, IUST EE Scientific Association',
      caption: 'Electrical Circuits I Review & Problem-Solving Workshop — IUST Scientific Association',
      slotLabel: 'SLOT 9 · Electrical Circuits I Workshop Poster',
      blueprint: 'workshop-circuits',
      fit: 'contain',
      bgClass: 'bg-[#062430]',
    },
  },
];

export interface EducationItem {
  institution: string;
  subInstitution?: string;
  degree: string;
  timeline: string;
  detail: string;
}

export const EDUCATION: EducationItem[] = [
  {
    institution: 'Iran University of Science and Technology (IUST)',
    degree: 'B.Sc. in Electrical and Electronics Engineering (Electronics Focus)',
    timeline: '2023 – 2027 (Expected)',
    detail:
      'Core specialization in Embedded Systems, Analog & Digital Circuit Design, Electromagnetics, and Automotive Electronics.',
  },
  {
    institution: 'National Organization for Development of Exceptional Talents (Sampad)',
    subInstitution: 'Allameh Jafari High School',
    degree: 'High School Diploma',
    timeline: 'GPA: 19.68 / 20',
    detail:
      'Mathematics & Physics track; initiated first commercial hardware product (50+ modular classroom stereo microphone units).',
  },
];

export interface SkillGroup {
  id: string;
  title: string;
  subtitle: string;
  skills: string[];
}

export const SKILL_GROUPS: SkillGroup[] = [
  {
    id: 'embedded-automotive',
    title: 'Embedded Systems & Automotive',
    subtitle: 'Firmware, vehicle networks & real-time control',
    skills: [
      'STM32',
      'ARM Architecture',
      'Bare-Metal Programming',
      'Embedded C',
      'C/C++',
      'CAN Bus (High-Speed & Fault-Tolerant Low-Speed)',
      'Vector CANoe',
      'TouchGFX',
      'Automotive Electronics',
      'Microcontrollers',
      'Arduino',
      'Simulink',
      'PID Control Systems',
    ],
  },
  {
    id: 'hardware-pcb',
    title: 'Hardware, PCB & Digital Design',
    subtitle: 'Schematic capture, DFM layout & bench bring-up',
    skills: [
      'Altium Designer',
      'Schematic Capture',
      'PCB Layout & DFM',
      'Hardware Architecture Design',
      'Prototyping & Validation',
      'FPGAs',
      'Micro Soldering',
      'Component-Level Troubleshooting',
      'Industrial Maintenance',
      'Analog & Digital Circuit Design',
      'Electromagnetics',
    ],
  },
  {
    id: 'software-ai',
    title: 'Software, AI & Web',
    subtitle: 'Computer vision, offline desktop tools & back-end APIs',
    skills: [
      'Python',
      'OpenCV & Computer Vision',
      'Django & Django REST Framework (DRF)',
      'Back-End Web Development',
      'HTML5 / CSS3 / JavaScript',
      'SQL',
      'Git & GitHub',
    ],
  },
];

export interface CertificationItem {
  id: string;
  title: string;
  issuer: string;
  issued: string;
  instructor?: string;
  credentialId?: string;
  verifyUrl?: string;
  image: ImageAsset;
}

export const CERTIFICATIONS: CertificationItem[] = [
  {
    id: 'cert-can-stm32',
    title: 'CAN Protocol Fundamentals with STM32 Microcontroller',
    issuer: 'FaraDars',
    issued: 'Issued Sep 2, 2026',
    instructor: 'Mohammad Hosseini',
    credentialId: '78BF6865',
    verifyUrl: 'https://faradars.org/verify/78BF6865',
    image: {
      src: IMAGES.certCanStm32,
      alt: 'CAN Protocol Fundamentals with STM32 Microcontroller certificate',
      caption: 'FaraDars — CAN Protocol Fundamentals with STM32 Microcontroller (ID: 78BF6865)',
      slotLabel: 'SLOT 10A · /images/cert-can-stm32.jpg',
      blueprint: 'certificate',
    },
  },
  {
    id: 'cert-altium',
    title: 'Altium Designer 2025 Comprehensive Course',
    issuer: 'Maktabkhooneh',
    issued: '2025',
    image: {
      src: IMAGES.certAltium,
      alt: 'Altium Designer 2025 Comprehensive Course certificate',
      caption: 'Maktabkhooneh — Altium Designer 2025 Comprehensive Course (2025)',
      slotLabel: 'SLOT 10B · /images/cert-altium.jpg',
      blueprint: 'certificate',
    },
  },
  {
    id: 'cert-arduino',
    title: 'System Design & Implementation with Arduino',
    issuer: 'Maktabkhooneh',
    issued: '2025',
    image: {
      src: IMAGES.certArduino,
      alt: 'System Design & Implementation with Arduino certificate',
      caption: 'Maktabkhooneh — System Design & Implementation with Arduino (2025)',
      slotLabel: 'SLOT 10C · /images/cert-arduino.jpg',
      blueprint: 'certificate',
    },
  },
  {
    id: 'cert-icpc',
    title: 'International Collegiate Programming Contest (ICPC Asia Tehran)',
    issuer: 'Sharif University of Technology',
    issued: '2024',
    image: {
      src: IMAGES.certIcpc,
      alt: 'ICPC Asia Tehran certificate from Sharif University of Technology',
      caption: 'ICPC Asia Tehran — Sharif University of Technology (2024)',
      slotLabel: 'SLOT 10D · /images/cert-icpc.jpg',
      blueprint: 'certificate',
    },
  },
  {
    id: 'cert-qbronze',
    title: 'QBronze178 Quantum Computing & Programming Workshop',
    issuer: 'QIran / QUST / IUST',
    issued: 'Nov–Dec 2025',
    image: {
      src: IMAGES.certQbronze,
      alt: 'QBronze178 Quantum Computing & Programming Workshop certificate',
      caption: 'QBronze178 Quantum Computing & Programming Workshop — QIran / QUST / IUST (Nov–Dec 2025)',
      slotLabel: 'SLOT 10E · /images/cert-qbronze.jpg',
      blueprint: 'certificate',
    },
  },
];

export const TESTIMONIAL = {
  paragraphs: [
    'I had the pleasure of mentoring Parsa during his internship, where he consistently impressed me with his enthusiasm, dedication, and strong willingness to learn.',
    'During his internship, Parsa developed a solid understanding of CAN bus communication and Vector CANoe. He went on to apply this knowledge in practical engineering projects, including programming ARM microcontrollers to interface with CAN networks and LCDs for the development of a digital instrument cluster.',
    'He also designed and implemented a CAN interface tool covering schematic design, PCB design, and embedded software development. The tool was intended to bridge a PC and a CAN network, enabling message transmission and CAN-based diagnostics. His ability to work across hardware and software, while combining theoretical knowledge with hands-on implementation, was particularly impressive.',
    'Beyond his technical capabilities, Parsa stands out for his persistence, follow-through, curiosity, and genuine passion for engineering. He is polite, motivated, proactive in learning new technologies, and eager to use modern tools and approaches. His practical hands-on experience and technical maturity are especially noteworthy for someone at his stage of professional development.',
    'I am confident that Parsa has the potential to grow into a capable and versatile engineer, and I highly recommend him to teams looking for a motivated individual with a strong learning mindset and a genuine interest in embedded systems and automotive electronics.',
  ],
  author: 'Behrouz Nourian',
  role: 'Head of Infotainment System at CROUSE (P.J.S) Co.',
  relationship: 'Direct Manager',
  date: 'October 20, 2026',
  logo: {
    src: IMAGES.crouseLogo,
    alt: 'CROUSE (P.J.S) Co. logo',
    caption: 'CROUSE (P.J.S) Co.',
    slotLabel: 'SLOT 11 · /images/crouse-logo.png',
    blueprint: 'logo' as BlueprintKind,
  },
};

export interface LanguageItem {
  name: string;
  proficiency: string;
  level: number; // 1 to 5
}

export const LANGUAGES: LanguageItem[] = [
  { name: 'Persian', proficiency: 'Native', level: 5 },
  { name: 'English', proficiency: 'Professional Working Proficiency', level: 4 },
  { name: 'Turkish', proficiency: 'Working Proficiency', level: 3 },
  { name: 'Azerbaijani', proficiency: 'Limited Working Proficiency', level: 2 },
  { name: 'Arabic', proficiency: 'Elementary Proficiency', level: 1 },
];
