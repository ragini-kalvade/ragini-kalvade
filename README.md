<div align="center">
<h1>Ragini Kalvade</h1>
<h3>Software Engineer | Product Engineering &amp; AI Systems</h3>
<p>I build products end to end — and the RAG, agent, and distributed systems underneath them.</p>
<p><sub>Chicago, IL · open to relocation</sub></p>

<a href="https://linkedin.com/in/ragini-kalvade"><img src="https://img.shields.io/badge/LinkedIn-Connect-0077B5?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn"></a>
<a href="mailto:raginikalvade@gmail.com"><img src="https://img.shields.io/badge/Email-Contact-D14836?style=flat-square&logo=gmail&logoColor=white" alt="Email"></a>
<a href="https://raginikalvade.medium.com/"><img src="https://img.shields.io/badge/Medium-Read-000000?style=flat-square&logo=medium&logoColor=white" alt="Medium"></a>
</div>

---

Data and AI-focused software engineer with 2+ years building AI product features, data
pipelines, ML systems, and backend services across enterprise and research environments —
currently on agent safety and multi-tenant hardening at GoFig and AI-assisted compliance
screening at SAP Taulia.

This repository is the source for my personal portfolio site — a single-page build with
an interactive signal globe, a project archive, and a light/dark theme.

## What I Work On

**Distributed core** — High-throughput trade-finance systems with Java, Spring Boot, and
Kafka, cutting KYC approval latency from 120ms to 2ms; tenant isolation and query deadlines
hardened in a multi-tenant product.

**Agents, retrieval &amp; safety** — RAG, GraphRAG, and multi-agent systems, plus the guardrails
around them: prompt-injection defense, human-in-the-loop approval, and spend caps on
unattended runs.

**Product &amp; interfaces** — Browser-based research tools, motion-tracking games, and
interactive interfaces shipped end to end: UX, front end, telemetry, and delivery to
studies in active use.

I move comfortably between the two halves of that list. On the product side the work is
scoping with stakeholders, owning a feature from interface to data model, and shipping
something people use. On the systems side it is throughput, fault tolerance, and the
retrieval and ML infrastructure that product depends on.

## Technical Expertise

**Languages**
Python, Java, Scala, TypeScript/JavaScript, SQL

**Product &amp; Front End**
React, JavaScript/TypeScript, REST &amp; FastAPI services, responsive UI, product telemetry,
usability testing, end-to-end feature ownership

**AI/ML &amp; Retrieval**
PyTorch, TensorFlow, scikit-learn, LangGraph, LangChain, RAG, GraphRAG, multi-agent systems,
LLM orchestration, NLP, model evaluation, MediaPipe

**AI Safety &amp; Governance**
Prompt-injection defense, guardrails, human-in-the-loop approval, LLM cost control,
threat modeling, multi-tenant isolation

**Distributed &amp; Streaming**
Apache Flink, Apache Spark, Kafka, Akka actors, checkpointing &amp; fault tolerance

**Infrastructure &amp; Cloud**
AWS (EMR, EKS, S3), GCP, Docker, Kubernetes, Jenkins, Elasticsearch/Kibana

**Data**
PostgreSQL, MySQL, MongoDB, Redis, Neo4j, DynamoDB, Delta Lake, Lucene, Pandas/NumPy,
ETL pipelines, time-series analysis

## Experience

### Product Engineer · Software Engineer — GoFig
*Chicago, IL (Remote) · Sep 2026 — Present*

- Shipped prompt-injection protection for LLM agent runs, gating any write that follows
  untrusted text (email, CRM notes, transcripts) on human approval.
- Delivered a proposal-to-signature pipeline on SignWell with automated blank detection,
  signature-field anchoring, countersign, and PDF preview.
- Built a deal heat-scoring model over email and calendar buying signals, with per-stage
  signal weights and config changes gated on approval.
- Cut runaway dashboard queries from a 300s ceiling to a 25s deadline and decoupled sessions
  from Redis, so a cache outage no longer signs users out.
- Remediated cross-org SQL and file access, Python sandbox escapes, and stored-script
  injection across ~25 modules of a multi-tenant CRM and email product.
- Built a per-org daily AI spend cap halting scheduled agent runs past 80% of budget.

### Risk, Compliance, and AI Intern — SAP Taulia
*Chicago, IL · Aug 2026 — Present*

- Led the KYC screening migration from Smartsheet and Apps Script into Jira as a single
  system of record, mapping 24–26 fields per issue type and importing 1,139 validated
  historical cases.
- Built an AI-assisted screening pipeline integrating Refinitiv World-Check entity screening
  and Gemini adverse-media screening with Jira over REST API, removing a manual copy-paste
  handoff from the analyst workflow.
- Built a forensic invoice-fraud tool in Python and Streamlit running 10 risk rules —
  Benford's Law deviation, structuring detection, duplicate funding — over full invoice
  populations, with SSO attribution on every alert resolution.
- Shipped an AI tools management hub for the risk and compliance team: a searchable registry
  by owner, category, and status, on an Apps Script CRUD backend with a React front end.
- Built an incident logging and reporting system on a 24-field schema covering 440+ incidents,
  surfacing 6 KPIs across 5 charts with AI-generated executive summaries.
- Designed a governance framework for agentic AI in regulated workflows, with
  confidence-threshold escalation tiers, 3-layer content safety, and audited decision traces.

### Graduate Research Assistant / Research Developer — UIC Fall Prevention Lab
*Chicago, IL · Jan 2025 — May 2026*

- Developed motion-tracking therapy applications with JavaScript and MediaPipe, deploying a
  low-latency experience on AWS for 60+ active participants.
- Implemented a registration pipeline on AWS Cognito and DynamoDB, owning schema design,
  JWT validation, and secure write operations.
- Built serverless APIs on AWS Lambda for gameplay data and analytics supporting therapist
  evaluation across 100+ sessions.
- Improved an ML fall-detection pipeline to 87% fall-risk classification accuracy across
  slip, trip, fall, and loss-of-balance scenarios.
- Standardized 200+ 60 FPS motion-tracking videos with MATLAB preprocessing to build
  time-series datasets for model training.

### Software Development Engineer, Corporate Bank Technology — Deutsche Bank
*Pune, India · Jul 2022 — Jul 2024*

- Automated customer and bank-reference extraction for KYC pre-clearance, cutting approval
  latency from 120ms to 2ms.
- Delivered a due-diligence service on Axiom (LMAX Disruptor) using Kafka for contract
  screening, with 80% unit and integration test coverage.
- Deployed a Python fuzzy-logic NLP service on OpenShift to flag high-risk goods in LoC
  transactions, reaching 95.6% accuracy with no false negatives on legacy data.
- Optimized a real-time cross-field search engine with Lucene, reducing query time from
  1.5s to 100ms; cut UI load from 2s to 250ms by moving lookup data from Oracle to MongoDB.
- Migrated TradePay to GCP with hardened IAM and unified logging, and automated compliance
  checks in CI/CD to cut release prep from ~45 minutes to under 5.

### Summer Intern, Risk, Finance, and Treasury Technology — Deutsche Bank
*Bangalore, India · May 2021 — Jul 2021*

- Led an ELK-stack POC unifying application logs into Elasticsearch, enabling sub-second
  search for trade-failure events via Kibana and reducing manual log investigation by ~75%.
- Structured and indexed heterogeneous trade-processing logs into searchable fields,
  improving traceability across failure events.

## Selected Projects

### ForecastingError404 — Agentic AI / Prediction Systems
Multi-agent forecasting system for Kalshi markets combining parallel model reasoning,
evidence fusion, and calibrated judge arbitration. Parallel DeepSeek and Claude pipelines
feed a judge agent that audits bias, confidence, and correlated errors, with category-aware
evidence gathered from nine external APIs plus Tavily search and graceful degradation.

**Stack:** Python, FastAPI, LangGraph, OpenRouter, Multi-Agent ·
[Code](https://github.com/ragini-kalvade/AI-Prophets-Forecasting404) ·
[Demo](https://youtu.be/i8Kv7EjxVyQ)

### Flink-Neo4j GraphRAG Pipeline — Streaming Systems / Graph Retrieval
Streaming GraphRAG system combining Flink, Neo4j, and Kubernetes for relationship-aware
retrieval. Processes document and entity streams with Apache Flink and models relationships
in Neo4j to improve graph-aware retrieval.

**Stack:** Flink, Neo4j, GraphRAG, EKS, Kubernetes ·
[Code](https://github.com/rkalv/MSR-Research-GraphRAG-Cloud-Pipeline) ·
[Demo](https://youtu.be/Xj0raJIpaqg)

### Distributed Systems Simulator — Distributed Systems / Algorithms
Actor-based simulator for distributed algorithms and message-passing behavior, modeling
snapshot markers, node state, and message flow for system-level experimentation.

**Stack:** Akka, Scala, Actors ·
[Code](https://github.com/rkalv/distributed-sys-simulator)

### Cloud-Native Incremental RAG Pipeline — ML Systems / Cloud Infrastructure
Large-scale document ingestion and retrieval pipeline with incremental reprocessing,
fault-tolerant checkpoints, and AWS deployment. Uses Spark, hashing, checkpoints, and cloud
orchestration to avoid redundant reprocessing across embeddings, indexing, and AWS-backed storage.

**Stack:** AWS, Spark, EMR, Delta Lake, RAG, Lucene ·
[Code](https://github.com/rkalv/incremental-spark-rag-pipeline) ·
[Demo](https://youtu.be/Nf04b2GoBq4)

### DoReMi — HRI / Robotics / UX Research
Human-centered piano tutor robot using expressive feedback and structured evaluation.
Real-time and summarized feedback modes support beginner piano practice through robot
expressions, lights, and structured evaluation.

**Stack:** HRI, Robotics, UX Research, Misty ·
[Publication](https://dl.acm.org/doi/10.1145/3776734.3794611)

## Education

**Master of Science, Computer Science** — University of Illinois, Chicago · 2024 — May 2026
GPA 4.0 / 4.0 · Specialized in Machine Learning and Distributed Systems.

**Bachelor of Technology, Computer Science** — NIT Bhopal · 2018 — 2022
GPA 8.4 / 10.0 · Graduated with First Class Honors.

## Interests

- Fault tolerance and checkpointing in distributed and streaming data systems
- Retrieval-augmented generation and graph-aware retrieval at scale
- Multi-agent reasoning, evidence fusion, and forecast calibration
- Product engineering: owning a feature from interface to data model and shipping it
- Human-centered computing and research engineering

---

<div align="center">
<sub>Open to product engineering, full-stack, software engineering, AI/ML systems, backend,
distributed systems, and research engineering roles.</sub>
</div>
