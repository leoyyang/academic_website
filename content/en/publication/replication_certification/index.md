---
title: "Replication Certification at Publication: Checkable by Anyone, Anywhere, in Seconds, Forever"
authors:
  - Gary King
  - Yiqing Xu
  - Leo Y. Yang
date: "2026-11-04T00:00:00Z"
publishDate: "2026-11-04T00:00:00Z"
publication_types: ["3"]
publication: "Working paper"
featured: true
tags: ["Metascience"]
research_topics: ["GenAI"] # Existing homepage filter label: AI & research methods.
summary: "We introduce replication certificates that connect deposited data and code to a recorded computational run. Signed, timestamped records let journals and future researchers check the evidence without repeating the full analysis each time."
abstract: >-
  Authors increasingly deposit replication datasets—the data and code behind publications—in archives, and journals increasingly require them to, under progressively onerous rules. But a deposit alone proves little, so authors keep paying: months for the journal’s reanalyses, years answering readers’ questions, and rancor as failed replications become accusations because no record establishes what actually ran. We introduce a replication certificate: a cryptographically signed record of the deposited files and logged output. It replaces the journal’s reanalyses with evidence anyone can check in seconds, which no one, including the archive, can backdate, and no one can fake without risking detection. Certification asks little of anyone and benefits everyone: The author deposits, then reruns the analysis once under a random seed the archive computes from the deposit’s hash and a blockchain block; the archive signs, timestamps (in that blockchain), and stores the record—confidential data included—without rerunning anything; the journal merely checks a website for the certificate; and anyone can check or replay any step decades later.
links:
  - name: arXiv
    url: "https://arxiv.org/abs/2611.09214"
    icon_pack: ai
    icon: arxiv
  - name: Certify (beta)
    url: "https://certify.iq.harvard.edu/"
url_pdf: "https://arxiv.org/pdf/2611.09214"
url_project: "https://certify.iq.harvard.edu/"

# Plain-language key points and Q&A, drawn from the abstract (shown on the page and used in FAQ structured data).
key_points:
  - "A replication certificate is a cryptographically signed record of the deposited files and the output logged when the analysis ran."
  - "Anyone can check it in seconds. No one, including the archive, can backdate it, and no one can fake it without risking detection."
  - "The author reruns the analysis once under a random seed that the archive computes from the deposit's hash and a blockchain block. The archive signs, timestamps and stores the record, confidential data included, without rerunning anything."
  - "A journal only checks a website for the certificate, and anyone can check or replay any step decades later."
faq:
  - q: "What is a replication certificate?"
    a: "A cryptographically signed record that links a specific set of deposited files to the output recorded during a run, so readers can check that record without rerunning the full analysis."
  - q: "What does the certificate not show?"
    a: "It does not establish that the research design is valid or that the scientific conclusions follow."
  - q: "What does a journal have to do?"
    a: "Check a website for the certificate. The journal no longer needs to rerun the analysis itself."
  - q: "Can I use it now?"
    a: "Certify, the software that implements certification, is available in public beta at certify.iq.harvard.edu."
---

[Read the paper (PDF)](https://arxiv.org/pdf/2611.09214) · [BibTeX citation](cite.bib)

Certify is currently available in beta.

## What the certificate verifies

The certificate links a specific set of deposited files to the output recorded during a run. It helps readers check that record without rerunning the full analysis. It does not establish that the research design is valid or that the scientific conclusions follow. For the protocol and its assumptions, see the [paper on arXiv](https://arxiv.org/abs/2611.09214).
