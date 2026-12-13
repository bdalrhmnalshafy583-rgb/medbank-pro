(() => {
  const samples = [
    {
      "q": "According to the Hagen-Poiseuille equation, which factor has the most dramatic effect on blood flow and vascular resistance?",
      "options": [
        "Vessel length",
        "Pressure difference across the vessel",
        "Blood viscosity",
        "Radius of the blood vessel"
      ],
      "correct": 3,
      "explanation": "Vascular resistance (\\R\\) is inversely proportional to the fourth power of the vessel radius (\\R \\propto 1/r^4\\), and blood flow (\\F\\) is directly proportional to \\r^4\\ . Because radius is raised to the fourth power in the Hagen-Poiseuille equation, minor changes in vessel caliber (e.g., via arteriolar constriction or dilation) exert an exponentially greater effect on resistance and blood flow than changes in vessel length, pressure gradient, or fluid viscosity .\n- **Egyptian Arabic Clinical Summary**: **نصف قطر الوعاء الدموي (Vessel radius)** هو أهم عامل بيتحكم في المقاومة وتدفق الدم، عشان العلاقة بينهم أس 4 (\\r^4\\)، يعني أي تغير صغير في قطر الشريان بيغير المقاومة والتدفق بشكل ضخم جداً.\n- **Source**: Department book 2026 (Q434) / Physio CVS (qs) 2027 (Page 231) .\n- **Audit Note**: Arterioles serve as the principal \"resistance vessels\" in the cardiovascular system primarily because their rich smooth muscle walls allow dynamic manipulation of their radius .",
      "module": "CVS"
    },
    {
      "q": "A patient diagnosed with polycythemia vera presents with a marked increase in hematocrit and blood viscosity. What is the expected effect on blood flow and total peripheral resistance assuming all other hemodynamic variables remain constant?",
      "options": [
        "Increased blood flow and increased peripheral resistance",
        "Decreased blood flow and increased peripheral resistance",
        "Increased blood flow and decreased peripheral resistance",
        "Decreased blood flow and decreased peripheral resistance"
      ],
      "correct": 1,
      "explanation": "According to Poiseuille's law, vascular resistance (\\R\\) is directly proportional to blood viscosity (\\η\\) . Elevated hematocrit in polycythemia significantly increases blood viscosity, which elevates peripheral resistance and impedes total circulatory blood flow .\n- **Egyptian Arabic Clinical Summary**: **زيادة كرات الدم الحمراء في مرض الـ Polycythemia بتزود لزوجة الدم (Viscosity)**، واللزوجة لما تزيد بتزود المقاومة الطرفية (Peripheral resistance) وتقلل سريان وتدفق الدم للأنسجة.\n- **Source**: Department book 2026 (Q439/Q441) / Physio CVS (qs) 2027 (Page 232) .\n- **Audit Note**: In clinical contrast, severe anemia reduces hematocrit and viscosity, causing decreased peripheral resistance and hyperdynamic/turbulent blood flow .",
      "module": "CVS"
    },
    {
      "q": "Which of the following best describes a characteristic feature of juxtamedullary nephrons?",
      "options": [
        "Short loop of Henle",
        "Glomeruli located in the outer cortex",
        "Formation of dilute urine",
        "Presence of vasa recta parallel to the loop of Henle"
      ],
      "correct": 3,
      "explanation": "Juxtamedullary nephrons constitute about 15% of all renal nephrons. Their glomeruli lie deep in the inner cortex, and they possess long loops of Henle that descend deep into the renal medulla . Their efferent arterioles give rise to specialized hair-pin vascular loops called vasa recta, which run parallel to the loops of Henle and are indispensable for maintaining the medullary osmotic gradient required to form concentrated urine .\n\n💡 خلاصة كلينيكية:\nالنيفرونات الجوكستاميدلاري (Juxtamedullary nephrons) بتتميز بوجود شبكة أوعية دموية متوازية مع التواء هينلي اسمها الفازا ريكتا (vasa recta)، ودي أساسية لتكثيف البول والحفاظ على التدرج الأسموزي في نخاع الكلية .",
      "module": "RENAL"
    },
    {
      "q": "Which layer of Bowman's capsule is composed of podocytes?",
      "options": [
        "Parietal layer",
        "Visceral layer",
        "Basement membrane",
        "Glomerular layer"
      ],
      "correct": 1,
      "explanation": "الطبقة الحشوية لمحفظة بومان (Visceral layer of Bowman's capsule):\n- تتكون نسيجياً من خلايا طلائية حرشفية بسيطة متخصصة وعالية التمايز تُعرف بالخلايا الحولية (Podocytes).\n- بينما تتكون الطبقة الجدارية (Parietal layer) من ظهارة حرشفية بسيطة عادية.",
      "module": "RENAL"
    }
  ];
  const host = document.getElementById('sample-body');
  let position = 0;
  function renderSample() {
    const sample = samples[position];
    host.innerHTML = `<p style="margin:12px 0">${sample.module} · ${position + 1} من ${samples.length}</p>
      <p dir="ltr" style="text-align:left"></p>
      <div class="sample-answers"></div>
      <p role="status" style="margin-block:12px;white-space:pre-line"></p>
      <button type="button" class="btn btn-secondary" hidden></button>`;
    host.querySelector('p[dir]').textContent = sample.q;
    const answers = host.querySelector('.sample-answers');
    const next = host.lastElementChild;
    next.style.display = 'none';
    next.textContent = position === samples.length - 1 ? 'جرّب من الأول' : 'السؤال التالي';
    next.onclick = () => {
      position = (position + 1) % samples.length;
      renderSample();
      host.scrollIntoView({ block: 'nearest' });
    };
    for (const [index, option] of sample.options.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-secondary';
      button.style.cssText = 'width:100%;margin-top:7px;text-align:left;white-space:normal;justify-content:start;direction:ltr';
      button.textContent = option;
      button.onclick = () => {
        for (const answer of answers.children) answer.disabled = true;
        answers.children[sample.correct].textContent = '✓ ' + sample.options[sample.correct];
        const feedback = index === sample.correct ? 'إجابة صحيحة' : 'الإجابة الصحيحة هي ' + sample.options[sample.correct];
        host.querySelector('[role=status]').textContent = feedback + '\n' + sample.explanation.replaceAll('\\', '').replaceAll('**', '');
        next.hidden = false;
        next.style.display = 'inline-flex';
      };
      answers.append(button);
    }
  }
  renderSample();
})();
