export function createInitialData() {
  return {
    profile: {
      name: "Alex",
      username: "alex_study",
      email: "alex@xytrox.edu",
      password: "Password123",
      avatarUrl: "",
      bio: "Focused on mastering my courses one session at a time.",
      tier: "free", // "free" | "pro"
      loggedIn: true,
      onboarded: false,
      level: "university", // "secondary" | "university"
      institution: "University • Year 2",
      courseOfStudy: "Computer Science",
      selectedCourses: [],
      learningStyles: ["Step-by-Step Examples", "Active Recall Flashcards"],
      uninterestedTriggers: ["Long walls of text", "Getting stuck with no help"],
      motivators: ["Seeing progress & streaks", "Short bite-sized sessions"],
      studyChallenge: "Retaining complex concepts long-term",
      studyRhythm: "Afternoon & Evening",
      staceyTone: "Encouraging & Structured",
      secondaryTrack: "A-Level / AP Sciences & Math",
      universityTrack: "Computer Science & Applied Math",
      dailyGoalMinutes: 120,
      streakDays: 0,
      xp: 0,
      weeklyXp: 0,
      weeklyGamePoints: 0,
      proEarnedByLeaderboard: false,
      xyChatCode: String(Math.floor(100000 + Math.random() * 900000)),
      theme: "dark"
    },
    leaderboardMeta: {
      lastResetAt: new Date().toISOString(),
      lastWeekWinner: null
    },
    notifications: [
      {
        id: "notif-welcome",
        title: "Welcome to Xytrox Learn",
        body: "Weekly Leaderboard resets automatically every Sunday at 8:00 PM. Top #1 earns Xytrox Pro!",
        time: "Just now",
        read: false
      }
    ],
    stats: {
      quizzesTaken: 0,
      quizzesPassed: 0,
      totalQuizCorrect: 0,
      totalQuizQuestions: 0,
      flashcardsReviewed: 0,
      tasksCompleted: 0,
      activityLog: []
    },
    thoughts: [],
    studyRooms: {
      // Rooms keyed by normalized course/subject; max 10 real users + Stacey (11 total)
      "general-study": {
        id: "general-study",
        name: "General Study Room",
        members: [],
        messages: [
          {
            id: "sr-stacey-welcome",
            isStacey: true,
            username: "stacey_ai",
            name: "Stacey",
            badge: "AI Moderator",
            avatarUrl: "",
            text: "Welcome to the Study Room! Max 10 students per course room. Keep discussions strictly academic — mention @stacey anytime if you need help.",
            time: "Now"
          }
        ]
      }
    },
    weeklyHours: [
      { day: "Mon", minutes: 0 },
      { day: "Tue", minutes: 0 },
      { day: "Wed", minutes: 0 },
      { day: "Thu", minutes: 0 },
      { day: "Fri", minutes: 0 },
      { day: "Sat", minutes: 0 },
      { day: "Sun", minutes: 0 }
    ],
    courses: {
      secondary: [
        {
          id: "sec-math",
          title: "Higher Mathematics",
          tag: "Calculus & Trigonometry",
          progress: 0,
          mastery: "New",
          nextTopic: "Integration by Substitution",
          dueCount: 6,
          color: "#8b5cf6"
        },
        {
          id: "sec-bio",
          title: "Cell Biology & Genetics",
          tag: "A-Level / AP Bio",
          progress: 0,
          mastery: "New",
          nextTopic: "Transcription & mRNA Processing",
          dueCount: 9,
          color: "#a855f7"
        },
        {
          id: "sec-phys",
          title: "Mechanics & Waves",
          tag: "Physics",
          progress: 0,
          mastery: "New",
          nextTopic: "Simple Harmonic Motion",
          dueCount: 4,
          color: "#7c3aed"
        },
        {
          id: "sec-hist",
          title: "Modern World History",
          tag: "Essay & Source Analysis",
          progress: 0,
          mastery: "New",
          nextTopic: "Cold War Diplomacy (1953–1962)",
          dueCount: 3,
          color: "#c084fc"
        }
      ],
      university: [
        {
          id: "uni-dsa",
          title: "Data Structures & Algorithms",
          tag: "CS 201 • Core",
          progress: 0,
          mastery: "New",
          nextTopic: "Dynamic Programming on Trees",
          dueCount: 8,
          color: "#8b5cf6"
        },
        {
          id: "uni-linalg",
          title: "Linear Algebra & Eigenvalues",
          tag: "MATH 214",
          progress: 0,
          mastery: "New",
          nextTopic: "Singular Value Decomposition (SVD)",
          dueCount: 5,
          color: "#a855f7"
        },
        {
          id: "uni-neuro",
          title: "Cognitive Neuroscience",
          tag: "PSYC 302 • Seminar",
          progress: 0,
          mastery: "New",
          nextTopic: "Long-Term Potentiation & Memory",
          dueCount: 7,
          color: "#7c3aed"
        },
        {
          id: "uni-econ",
          title: "Macroeconomic Policy",
          tag: "ECON 205",
          progress: 0,
          mastery: "New",
          nextTopic: "IS-LM & Monetary Transmission",
          dueCount: 3,
          color: "#c084fc"
        }
      ]
    },
    tasks: [
      {
        id: "t1",
        title: "Review 8 Dynamic Programming flashcards",
        subject: "Data Structures & Algorithms",
        level: "university",
        duration: "15 min",
        done: false
      },
      {
        id: "t2",
        title: "Summarize Lecture 7: Eigenvalues & Diagonalization",
        subject: "Linear Algebra",
        level: "university",
        duration: "25 min",
        done: true
      },
      {
        id: "t3",
        title: "Complete 5-question Adaptive Quiz on Synaptic Plasticity",
        subject: "Cognitive Neuroscience",
        level: "university",
        duration: "10 min",
        done: false
      },
      {
        id: "t4",
        title: "Practice 6 Integration by Substitution problems",
        subject: "Higher Mathematics",
        level: "secondary",
        duration: "20 min",
        done: false
      },
      {
        id: "t5",
        title: "Revise DNA Replication vs Transcription flashcards",
        subject: "Cell Biology & Genetics",
        level: "secondary",
        duration: "15 min",
        done: true
      },
      {
        id: "t6",
        title: "Write PEEL paragraph for Cold War source question",
        subject: "Modern World History",
        level: "secondary",
        duration: "25 min",
        done: false
      }
    ],
    deadlines: [
      {
        id: "d1",
        title: "Algorithms Midterm Exam",
        course: "CS 201",
        level: "university",
        daysLeft: 4,
        priority: "high"
      },
      {
        id: "d2",
        title: "Linear Algebra Problem Set 5",
        course: "MATH 214",
        level: "university",
        daysLeft: 7,
        priority: "medium"
      },
      {
        id: "d3",
        title: "A-Level / AP Calculus Mock Paper",
        course: "Higher Mathematics",
        level: "secondary",
        daysLeft: 5,
        priority: "high"
      },
      {
        id: "d4",
        title: "Biology Lab Report: Enzyme Kinetics",
        course: "Cell Biology",
        level: "secondary",
        daysLeft: 9,
        priority: "medium"
      }
    ],
    decks: [
      {
        id: "deck-dsa",
        title: "Algorithms & Complexity",
        level: "university",
        subject: "Computer Science",
        cards: [
          {
            id: "c1",
            front: "What is the time complexity of Dijkstra's algorithm using a binary min-heap?",
            back: "O((V + E) log V), where V is the number of vertices and E is the number of edges.",
            confidence: 3
          },
          {
            id: "c2",
            front: "When does Dynamic Programming apply to a problem?",
            back: "When the problem exhibits both (1) Optimal Substructure and (2) Overlapping Subproblems.",
            confidence: 4
          },
          {
            id: "c3",
            front: "Why is QuickSort preferred over MergeSort in practice for in-memory arrays?",
            back: "Better cache locality, O(log n) average auxiliary space (in-place partitioning), and smaller constant factors despite O(n²) worst case.",
            confidence: 2
          },
          {
            id: "c4",
            front: "What invariant does a Max-Heap maintain?",
            back: "Every parent node has a key greater than or equal to the keys of its children, guaranteeing the maximum element is at the root.",
            confidence: 4
          }
        ]
      },
      {
        id: "deck-linalg",
        title: "Linear Algebra Essentials",
        level: "university",
        subject: "Mathematics",
        cards: [
          {
            id: "c5",
            front: "What defines an eigenvector v of a square matrix A?",
            back: "A non-zero vector v such that Av = λv for some scalar eigenvalue λ.",
            confidence: 3
          },
          {
            id: "c6",
            front: "When is an n×n matrix A diagonalizable?",
            back: "When A has n linearly independent eigenvectors (equivalently, geometric multiplicity equals algebraic multiplicity for every eigenvalue).",
            confidence: 2
          },
          {
            id: "c7",
            front: "What does the Rank-Nullity Theorem state?",
            back: "For a linear map T: V → W (finite-dimensional V), dim(V) = rank(T) + nullity(T).",
            confidence: 4
          }
        ]
      },
      {
        id: "deck-sec-bio",
        title: "Cell Biology & Genetics",
        level: "secondary",
        subject: "Biology",
        cards: [
          {
            id: "c8",
            front: "What is the difference between Mitosis and Meiosis?",
            back: "Mitosis produces 2 genetically identical diploid cells for growth/repair; Meiosis produces 4 genetically unique haploid gametes for sexual reproduction.",
            confidence: 4
          },
          {
            id: "c9",
            front: "Which enzyme synthesizes mRNA from a DNA template during transcription?",
            back: "RNA Polymerase (binds to the promoter region and adds complementary RNA nucleotides 5' → 3').",
            confidence: 3
          },
          {
            id: "c10",
            front: "Why are enzymes specific to their substrates?",
            back: "Because their active site has a unique 3D tertiary structure complementary to the substrate (induced-fit model).",
            confidence: 3
          }
        ]
      },
      {
        id: "deck-sec-math",
        title: "Calculus & Algebra Core",
        level: "secondary",
        subject: "Mathematics",
        cards: [
          {
            id: "c11",
            front: "State the Chain Rule for differentiating f(g(x)).",
            back: "d/dx [f(g(x))] = f'(g(x)) · g'(x).",
            confidence: 4
          },
          {
            id: "c12",
            front: "What is the discriminant of ax² + bx + c = 0, and what does Δ > 0 tell you?",
            back: "Δ = b² - 4ac. When Δ > 0, the quadratic equation has two distinct real roots.",
            confidence: 3
          }
        ]
      }
    ],
    notes: [
      {
        id: "n1",
        title: "Eigenvalues, Eigenvectors & SVD",
        subject: "Linear Algebra",
        level: "university",
        updatedAt: "Today, 10:15 AM",
        content: `An eigenvalue λ and eigenvector v satisfy Av = λv, meaning A only scales v without changing its direction.
To find eigenvalues, solve the characteristic equation det(A - λI) = 0.
Once eigenvalues are found, substitute each λ back into (A - λI)v = 0 to find the eigenspace.
Symmetric matrices always have real eigenvalues and orthogonal eigenvectors (Spectral Theorem).
Singular Value Decomposition (SVD) generalizes eigendecomposition to any m×n matrix: A = UΣVᵀ, which is essential for PCA, dimensionality reduction, and recommender systems.`
      },
      {
        id: "n2",
        title: "Cellular Respiration & ATP Yield",
        subject: "Cell Biology",
        level: "secondary",
        updatedAt: "Yesterday",
        content: `Aerobic respiration converts glucose and oxygen into carbon dioxide, water, and ATP: C6H12O6 + 6O2 → 6CO2 + 6H2O + ~32-38 ATP.
Stage 1: Glycolysis in the cytoplasm splits glucose (6C) into 2 pyruvate (3C), netting 2 ATP and 2 NADH.
Stage 2: Link Reaction & Krebs Cycle in the mitochondrial matrix oxidize acetyl-CoA, releasing CO2 and generating NADH, FADH2, and 2 ATP.
Stage 3: Oxidative Phosphorylation on the inner mitochondrial membrane (cristae) uses the electron transport chain and chemiosmosis via ATP synthase, with oxygen as the final electron acceptor.`
      }
    ],
    quizzes: {
      secondary: [
        {
          id: "qs1",
          subject: "Higher Mathematics",
          question: "What is the derivative of f(x) = (3x² + 1)⁴ with respect to x?",
          options: [
            "4(3x² + 1)³",
            "24x(3x² + 1)³",
            "6x(3x² + 1)³",
            "12x(3x² + 1)⁴"
          ],
          correctIndex: 1,
          explanation: "By the Chain Rule: 4(3x² + 1)³ · d/dx(3x² + 1) = 4(3x² + 1)³ · 6x = 24x(3x² + 1)³."
        },
        {
          id: "qs2",
          subject: "Cell Biology",
          question: "Which organelle is the site of oxidative phosphorylation and ATP synthase activity?",
          options: [
            "Rough Endoplasmic Reticulum",
            "Golgi Apparatus",
            "Inner Mitochondrial Membrane (Cristae)",
            "Nucleolus"
          ],
          correctIndex: 2,
          explanation: "The electron transport chain and ATP synthase are embedded in the folded inner mitochondrial membrane (cristae) to maximize surface area."
        },
        {
          id: "qs3",
          subject: "Physics",
          question: "In Simple Harmonic Motion, where is the magnitude of acceleration greatest?",
          options: [
            "At the equilibrium position",
            "At maximum displacement (amplitude)",
            "Halfway between equilibrium and amplitude",
            "Acceleration is constant throughout"
          ],
          correctIndex: 1,
          explanation: "Since a = -ω²x, acceleration is directly proportional to displacement x, so its magnitude is maximum at x = ±A."
        },
        {
          id: "qs4",
          subject: "Chemistry",
          question: "According to Le Chatelier's Principle, increasing pressure on N₂(g) + 3H₂(g) ⇌ 2NH₃(g) shifts equilibrium:",
          options: [
            "To the left (more reactants)",
            "To the right (more ammonia)",
            "No shift occurs",
            "Only the rate constant changes"
          ],
          correctIndex: 1,
          explanation: "There are 4 moles of gas on the left and 2 moles on the right. Higher pressure favors the side with fewer gas molecules (right)."
        }
      ],
      university: [
        {
          id: "qu1",
          subject: "Data Structures & Algorithms",
          question: "Which recurrence relation describes the time complexity of Merge Sort?",
          options: [
            "T(n) = T(n-1) + O(n)",
            "T(n) = 2T(n/2) + O(n)",
            "T(n) = 2T(n/2) + O(1)",
            "T(n) = T(n/2) + O(log n)"
          ],
          correctIndex: 1,
          explanation: "Merge Sort divides the array into 2 halves of size n/2 and merges them in O(n) time, giving T(n) = 2T(n/2) + O(n) = O(n log n) by the Master Theorem."
        },
        {
          id: "qu2",
          subject: "Linear Algebra",
          question: "If a 3×3 matrix A has determinant det(A) = 0, which statement MUST be true?",
          options: [
            "A is orthogonal",
            "All eigenvalues of A are positive",
            "A is singular (non-invertible) and has 0 as an eigenvalue",
            "The columns of A span ℝ³"
          ],
          correctIndex: 2,
          explanation: "det(A) = 0 means the columns are linearly dependent, A is not invertible, and Ax = 0 has a non-trivial solution (λ = 0 is an eigenvalue)."
        },
        {
          id: "qu3",
          subject: "Cognitive Neuroscience",
          question: "Which receptor acts as a coincidence detector during Long-Term Potentiation (LTP) in the hippocampus?",
          options: [
            "GABA-A receptor",
            "NMDA glutamate receptor",
            "Nicotinic acetylcholine receptor",
            "D2 dopamine receptor"
          ],
          correctIndex: 1,
          explanation: "NMDA receptors require both presynaptic glutamate binding and postsynaptic depolarization (to expel the Mg²⁺ block) before allowing Ca²⁺ influx."
        },
        {
          id: "qu4",
          subject: "Macroeconomics",
          question: "In the standard IS-LM model, an expansionary monetary policy shifts:",
          options: [
            "The LM curve right, lowering interest rates and raising output",
            "The IS curve left, raising interest rates",
            "The LM curve left, raising interest rates",
            "Neither curve in the short run"
          ],
          correctIndex: 0,
          explanation: "Increasing the real money supply shifts the LM curve rightward, reducing the equilibrium interest rate and stimulating investment and output."
        }
      ]
    }
  };
}
