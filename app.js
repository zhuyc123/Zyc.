const state = {
  profile: {
    name: "林知远",
    regionId: "sh",
    district: "浦东新区",
    stage: "中考",
    grade: "初三",
    examType: "统一招生",
    track: "市实验性示范性高中",
    talent: "科技特长",
    batch: "市重点 / 实验班",
    rank: "前 12%",
    gender: "男",
  },
  subjects: [],
  sports: [],
  preferences: [],
  actions: [
    { title: "补齐理化错题模型", detail: "把近三次考试错题按知识域归档", done: false },
    { title: "体育专项测试复盘", detail: "耐力跑配速与核心力量训练拆成两组", done: true },
    { title: "准备科创作品说明", detail: "突出问题、方法、证据和个人贡献", done: false },
  ],
  filter: "all",
  query: "",
  schoolRegion: "local",
  includeNational: false,
  syncVersion: 0,
};

const viewTitles = {
  dashboard: "升学决策总览",
  profile: "学生档案",
  score: "成绩诊断",
  schools: "院校匹配",
  sports: "体育达标",
  simulation: "模拟招录",
  report: "成长报告",
  data: "数据中心",
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getRegion(regionId = state.profile.regionId) {
  return DB.regions.find((region) => region.id === regionId) || DB.regions[0];
}

function getStageConfig(region = getRegion(), stage = state.profile.stage) {
  return region.stages[stage] || Object.values(region.stages)[0];
}

function getSource(id) {
  return DB.dataSources.find((source) => source.id === id);
}

function getActiveSchools() {
  return DB.schools.filter((school) => school.stage === state.profile.stage);
}

function schoolLocationLabel(school) {
  return [school.cityName || school.district, school.county]
    .filter(Boolean)
    .filter((item, index, list) => list.indexOf(item) === index)
    .join(" · ");
}

function normalizePlace(value = "") {
  return value
    .replace(/土家族苗族自治州/g, "湘西")
    .replace(/自治州|地区|新区|示范区|开发区|管理区|市|区|县/g, "")
    .trim();
}

function schoolMatchesDistrict(school) {
  const target = normalizePlace(state.profile.district);
  if (!target) return false;
  return [school.cityName, school.district, school.county]
    .filter(Boolean)
    .map(normalizePlace)
    .some((place) => place && (place === target || place.includes(target) || target.includes(place)));
}

function getLocalSchools() {
  return getActiveSchools()
    .filter((school) => school.regionId === state.profile.regionId)
    .sort((a, b) => {
      const districtSort = Number(schoolMatchesDistrict(b)) - Number(schoolMatchesDistrict(a));
      if (districtSort) return districtSort;
      const sourceSort = Number(Boolean(b.dataOrigin)) - Number(Boolean(a.dataOrigin));
      if (sourceSort) return sourceSort;
      return a.name.localeCompare(b.name, "zh-Hans-CN");
    });
}

function copySubjects() {
  return getStageConfig().subjectSet.map((item) => ({ ...item }));
}

function copySports() {
  return getStageConfig().sports.projects.map((item) => ({ ...item }));
}

function getTotalScore() {
  return state.subjects.reduce((sum, item) => sum + Number(item.score), 0);
}

function getMaxScore() {
  return state.subjects.reduce((sum, item) => sum + Number(item.max), 0);
}

function getSportsScore() {
  return Math.round(state.sports.reduce((sum, item) => sum + item.value * item.weight, 0));
}

function getSportsBoost() {
  return Math.round((getSportsScore() - 60) * 0.55);
}

function rankBonus() {
  const rank = state.profile.rank;
  if (rank.includes("5")) return 12;
  if (rank.includes("12")) return 7;
  if (rank.includes("25")) return 2;
  if (rank.includes("40")) return -5;
  return 0;
}

function getSchoolProbability(school) {
  const total = getTotalScore();
  const sameRegionBonus = school.regionId === state.profile.regionId ? 8 : -4;
  const talentBonus = state.profile.talent.includes("体育") && school.tags.includes("体育特长") ? 12 : 0;
  const techBonus = state.profile.talent.includes("科技") && school.tags.some((tag) => tag.includes("科") || tag.includes("强基")) ? 10 : 0;
  const artBonus = state.profile.talent.includes("艺术") && school.tags.some((tag) => tag.includes("艺术") || tag.includes("传媒")) ? 8 : 0;
  const sportsBonus = school.tags.includes("体育特长") ? getSportsBoost() : Math.round(getSportsBoost() * 0.18);
  const diff = total + sameRegionBonus + talentBonus + techBonus + artBonus + sportsBonus + rankBonus() - school.line;
  const scale = state.profile.stage === "中考" ? 0.72 : 1.05;
  return clamp(Math.round(52 + diff * scale), 6, 97);
}

function getSchoolTier(school) {
  const probability = getSchoolProbability(school);
  if (probability >= 78) return "safe";
  if (probability >= 48) return "match";
  return "reach";
}

function tierLabel(tier) {
  return { safe: "保底", match: "稳妥", reach: "冲刺" }[tier] || "匹配";
}

function getReadiness() {
  const scoreRate = getTotalScore() / getMaxScore();
  const sportsRate = getSportsScore() / 100;
  const prefRate = clamp(state.preferences.length / 5, 0.25, 1);
  const profileRate = state.profile.name && state.profile.regionId && state.profile.examType ? 0.94 : 0.58;
  return Math.round((scoreRate * 0.42 + sportsRate * 0.22 + prefRate * 0.18 + profileRate * 0.18) * 100);
}

function schoolLogo(school, className = "") {
  const [a, b] = school.colors || ["#17201d", "#0e9aa7"];
  return `<span class="school-logo ${className}" style="--logo-a:${a};--logo-b:${b}" aria-label="${school.name}校标">${school.logo || school.name.slice(0, 1)}</span>`;
}

function schoolOrigin(school) {
  return school.dataOrigin || "演示学校样本";
}

function fillSelect(select, values, selected) {
  if (!select) return;
  select.innerHTML = values.map((value) => `<option value="${value}">${value}</option>`).join("");
  if (values.includes(selected)) select.value = selected;
}

function fillRegionSelect(select, selected, includeLocal = false) {
  if (!select) return;
  const options = includeLocal
    ? [`local::当前地区：${getRegion().name}`, ...DB.regions.map((region) => `${region.id}::${region.name}`)]
    : DB.regions.map((region) => `${region.id}::${region.name}`);
  select.innerHTML = options
    .map((item) => {
      const [value, label] = item.split("::");
      return `<option value="${value}">${label}</option>`;
    })
    .join("");
  select.value = selected;
}

function applyProfileDefaults({ resetAcademic = false } = {}) {
  const region = getRegion();
  const stages = Object.keys(region.stages);
  if (!stages.includes(state.profile.stage)) state.profile.stage = stages[0];
  const config = getStageConfig(region);
  if (!region.districts.includes(state.profile.district)) state.profile.district = region.districts[0];
  if (!config.grades.includes(state.profile.grade)) state.profile.grade = config.grades[config.grades.length - 1];
  if (!config.examTypes.includes(state.profile.examType)) state.profile.examType = config.examTypes[0];
  if (!config.tracks.includes(state.profile.track)) state.profile.track = config.tracks[0];
  if (!config.batches.includes(state.profile.batch)) state.profile.batch = config.batches[0];
  if (resetAcademic || !state.subjects.length) state.subjects = copySubjects();
  if (resetAcademic || !state.sports.length) state.sports = copySports();
  if (resetAcademic || !state.preferences.length) {
    state.preferences = getLocalSchools()
      .slice(0, 3)
      .map((school) => school.id);
  }
}

function switchView(viewId) {
  $$(".view").forEach((view) => view.classList.toggle("active", view.id === viewId));
  $$(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === viewId));
  $("#viewTitle").textContent = viewTitles[viewId] || viewTitles.dashboard;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("active");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("active"), 2400);
}

function openModal(html) {
  $("#modalContent").innerHTML = html;
  $("#modalBackdrop").classList.add("active");
  $("#modalBackdrop").setAttribute("aria-hidden", "false");
}

function closeModal() {
  $("#modalBackdrop").classList.remove("active");
  $("#modalBackdrop").setAttribute("aria-hidden", "true");
}

function renderProfileOptions() {
  const form = $("#profileForm");
  if (!form) return;
  const region = getRegion();
  const config = getStageConfig(region);
  fillRegionSelect($("#regionSelect"), state.profile.regionId);
  fillSelect($("#districtSelect"), region.districts, state.profile.district);
  fillSelect($("#stageSelect"), Object.keys(region.stages), state.profile.stage);
  fillSelect($("#gradeSelect"), config.grades, state.profile.grade);
  fillSelect($("#examTypeSelect"), config.examTypes, state.profile.examType);
  fillSelect($("#trackSelect"), config.tracks, state.profile.track);
  fillSelect($("#batchSelect"), config.batches, state.profile.batch);
  Object.entries(state.profile).forEach(([key, value]) => {
    if (form.elements[key]) form.elements[key].value = value;
  });
}

function renderProfile() {
  const p = state.profile;
  const region = getRegion();
  const initial = p.name.slice(0, 1) || "学";
  $("#studentAvatar").textContent = initial;
  $("#profileAvatar").textContent = initial;
  $("#heroName").textContent = p.name;
  $("#heroMeta").textContent = `${region.name} · ${p.district} · ${p.grade} · ${p.stage}`;
  $("#profileName").textContent = p.name;
  $("#profileMeta").textContent = `${region.name}${p.district} · ${p.grade} · ${p.examType} · ${p.talent}`;
  $("#targetBatch").textContent = p.batch;
  $("#profileRank").textContent = p.rank;
  $("#profileScore").textContent = getTotalScore();
  renderProfileOptions();
  renderRegionPanels();
}

function renderRegionPanels() {
  const region = getRegion();
  const config = getStageConfig(region);
  $("#regionPolicyPanel").innerHTML = `
    <div class="policy-card">
      <strong>${config.policy.title}</strong>
      <p>${config.policy.summary}</p>
      <p class="coverage-note">${region.coverageStatus || "地区数据已接入，学校全量库可继续同步。"}</p>
      <div class="tag-list">${config.policy.highlights.map((item) => `<button class="tag tag-button" data-policy="${item}" type="button">${item}</button>`).join("")}</div>
      <div class="source-strip">${region.sources.map((id) => {
        const source = getSource(id);
        return `<button class="source-pill" data-source="${id}" type="button">${source ? source.name : id}</button>`;
      }).join("")}</div>
    </div>
  `;

  $("#regionSchoolsPanel").innerHTML = getLocalSchools()
    .slice(0, 4)
    .map((school) => `
      <button class="mini-school" data-detail="${school.id}" type="button">
        ${schoolLogo(school)}
        <span><strong>${school.name}</strong><small>${school.type} · ${getSchoolProbability(school)}%</small></span>
      </button>
    `)
    .join("");
}

function renderSubjects() {
  $("#subjectList").innerHTML = state.subjects
    .map((subject) => `
      <div class="subject-row">
        <header>
          <div>
            <strong>${subject.name}</strong>
            <div class="subject-meta"><span>满分 ${subject.max}</span><span>${Math.round((subject.score / subject.max) * 100)}%</span></div>
          </div>
          <span class="subject-score">${subject.score}</span>
        </header>
        <input type="range" min="0" max="${subject.max}" value="${subject.score}" data-subject="${subject.key}" aria-label="${subject.name}分数" />
        <div class="progress" style="--value:${Math.round((subject.score / subject.max) * 100)}%"><i></i></div>
      </div>
    `)
    .join("");

  $$("[data-subject]").forEach((input) => {
    input.addEventListener("input", (event) => {
      const item = state.subjects.find((subject) => subject.key === event.target.dataset.subject);
      item.score = Number(event.target.value);
      renderAll();
    });
  });
}

function renderSports() {
  const config = getStageConfig();
  const badge = $("#sportsStandardBadge");
  if (badge) badge.textContent = config.sports.sourceStatus || "演示标准";
  $("#sportsForm").innerHTML = `
    <div class="policy-card compact-policy">
      <strong>${getRegion().name}${state.profile.stage}体育标准库</strong>
      <p>${config.sports.structure}</p>
      <button class="secondary-button compact" data-source="sportsStandard" type="button">查看标准库说明</button>
    </div>
    ${state.sports
      .map((sport) => `
        <div class="sport-row">
          <header>
            <div>
              <strong>${sport.name}</strong>
              <div class="sport-meta"><span>${sport.hint}</span><span>${sport.unit}</span></div>
            </div>
            <span class="sport-score">${sport.value}</span>
          </header>
          <input type="range" min="40" max="100" value="${sport.value}" data-sport="${sport.key}" aria-label="${sport.name}评分" />
          <div class="progress" style="--value:${sport.value}%"><i></i></div>
        </div>
      `)
      .join("")}
  `;

  $$("[data-sport]").forEach((input) => {
    input.addEventListener("input", (event) => {
      const item = state.sports.find((sport) => sport.key === event.target.dataset.sport);
      item.value = Number(event.target.value);
      renderAll();
    });
  });
}

function renderDashboard() {
  const readiness = getReadiness();
  const activeSchools = getVisibleSchools({ ignoreQuery: true });
  const recommendations = activeSchools.filter((school) => getSchoolProbability(school) >= 45).length;
  $("#readinessScore").textContent = `${readiness}%`;
  $("#readinessBar").style.width = `${readiness}%`;
  $("#recommendedCount").textContent = recommendations;
  $("#sportsBoost").textContent = `+${Math.max(0, getSportsBoost())}`;
  $("#ringValue").textContent = readiness;
  $("#scoreRing").style.setProperty("--ring", `${readiness * 3.6}deg`);

  const radar = [
    { label: "文化课竞争力", value: Math.round((getTotalScore() / getMaxScore()) * 100) },
    { label: "体育与特长", value: getSportsScore() },
    { label: "志愿完整度", value: clamp(state.preferences.length * 22, 24, 100) },
    { label: "地区政策匹配", value: state.profile.regionId ? 92 : 52 },
  ];
  $("#radarList").innerHTML = radar
    .map((item) => `
      <button class="radar-item interactive-row" data-view-jump="${item.label.includes("体育") ? "sports" : item.label.includes("志愿") ? "simulation" : "score"}" type="button">
        <header><strong>${item.label}</strong><span>${item.value}%</span></header>
        <div class="progress" style="--value:${item.value}%"><i></i></div>
      </button>
    `)
    .join("");

  $("#actionList").innerHTML = state.actions
    .map((item, index) => `
      <button class="action-item ${item.done ? "done" : ""}" data-action="${index}" type="button">
        <span class="action-check">${item.done ? "✓" : ""}</span>
        <span><p>${item.title}</p><small>${item.detail}</small></span>
        <svg aria-hidden="true"><use href="#icon-arrow"></use></svg>
      </button>
    `)
    .join("");

  const tiers = ["safe", "match", "reach"];
  $("#schoolLanes").innerHTML = tiers
    .map((tier) => {
      const schools = activeSchools.filter((school) => getSchoolTier(school) === tier);
      return `
        <div class="lane">
          <header><strong>${tierLabel(tier)}</strong><span class="lane-count">${schools.length}</span></header>
          ${schools
            .slice(0, 3)
            .map((school) => `
              <button class="lane-school" data-detail="${school.id}" type="button">
                ${schoolLogo(school)}
                <span><strong>${school.name}</strong><small>${getSchoolProbability(school)}% 录取概率 · ${school.type}</small></span>
              </button>
            `)
            .join("")}
        </div>
      `;
    })
    .join("");
}

function renderScoreSummary() {
  const total = getTotalScore();
  const rate = Math.round((total / getMaxScore()) * 100);
  $("#totalScore").textContent = total;
  $("#scoreComment").textContent =
    rate >= 88 ? "高分段表现突出，可以设置更积极的冲刺梯度。" : rate >= 78 ? "达到稳妥梯度，可尝试 2 所冲刺学校。" : "建议扩大保底学校数量，并优先补齐短板科目。";

  const activeSchools = getVisibleSchools({ ignoreQuery: true });
  const safe = activeSchools.filter((school) => getSchoolTier(school) === "safe").length;
  const match = activeSchools.filter((school) => getSchoolTier(school) === "match").length;
  const reach = activeSchools.filter((school) => getSchoolTier(school) === "reach").length;
  const maxCount = Math.max(safe, match, reach, 1);
  $("#bandStack").innerHTML = [
    ["保底", safe, "band-safe"],
    ["稳妥", match, "band-match"],
    ["冲刺", reach, "band-reach"],
  ]
    .map(([label, count, cls]) => `
      <div class="band-item ${cls}">
        <strong>${label}</strong>
        <span class="band-track" style="--value:${(count / maxCount) * 100}%"><i></i></span>
        <span>${count} 所</span>
      </div>
    `)
    .join("");
}

function getVisibleSchools({ ignoreQuery = false } = {}) {
  const selectedRegion = state.schoolRegion === "local" ? state.profile.regionId : state.schoolRegion;
  const query = ignoreQuery ? "" : state.query.trim().toLowerCase();
  return getActiveSchools()
    .filter((school) => state.includeNational || school.regionId === selectedRegion)
    .filter((school) => {
      const tier = getSchoolTier(school);
      const byFilter = state.filter === "all" || state.filter === tier;
      const haystack = `${school.name} ${school.type} ${getRegion(school.regionId).name} ${schoolLocationLabel(school)} ${school.tags.join(" ")}`.toLowerCase();
      return byFilter && (!query || haystack.includes(query));
    })
    .sort((a, b) => {
      const localSort = Number(b.regionId === state.profile.regionId) - Number(a.regionId === state.profile.regionId);
      return localSort || getSchoolProbability(b) - getSchoolProbability(a);
    });
}

function renderSchoolControls() {
  fillRegionSelect($("#schoolRegionSelect"), state.schoolRegion, true);
  $("#includeNational").checked = state.includeNational;
}

function renderSchoolGrid() {
  renderSchoolControls();
  const schools = getVisibleSchools();
  $("#schoolGrid").innerHTML = schools.length
    ? schools
        .map((school) => {
          const probability = getSchoolProbability(school);
          const tier = getSchoolTier(school);
          const added = state.preferences.includes(school.id);
          return `
            <article class="school-card">
              <header>
                <div class="school-title">
                  ${schoolLogo(school)}
                  <div>
                    <h3>${school.name}</h3>
                    <p>${[getRegion(school.regionId).name, schoolLocationLabel(school), school.type, tierLabel(tier)].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
                <span class="pill">${probability}%</span>
              </header>
              <p>${school.notes}</p>
              <div class="origin-row">
                <span class="origin-pill">${schoolOrigin(school)}</span>
                <span>${school.dataOrigin ? "学校已加入院校匹配库" : "产品演示学校"} · ${school.tags.includes("待全量导入") ? "当地全量库待导入" : "可参与模拟"}</span>
              </div>
              <div class="tag-list">${school.tags.map((tag) => `<button class="tag tag-button" data-tag="${tag}" type="button">${tag}</button>`).join("")}</div>
              <div class="probability">
                <strong>${probability}%</strong>
                <div class="progress" style="--value:${probability}%"><i></i></div>
                <small>模拟录取概率 · 参考线 ${school.line} · 均分 ${school.avg} · 计划 ${school.seats}</small>
              </div>
              <div class="card-actions">
                <button class="secondary-button compact" data-detail="${school.id}" type="button">查看详情</button>
                <button class="primary-button compact" data-pref="${school.id}" type="button">${added ? "已加入" : "加入志愿"}</button>
              </div>
            </article>
          `;
        })
        .join("")
    : `<article class="panel"><h3>暂无匹配学校</h3><p>可以打开“显示跨区/全国参考”，或调整地区、学段、成绩和筛选条件。</p></article>`;
}

function renderSportsSummary() {
  const score = getSportsScore();
  $("#sportsScore").textContent = score;
  $("#sportsComment").textContent =
    score >= 90 ? "优秀线稳定，适合冲刺体育特色或综合素质加分场景。" : score >= 78 ? "接近优秀线，建议强化短板项目。" : "仍需达标训练，优先补齐低权重但易提升项目。";
  $("#sportsBreakdown").innerHTML = state.sports
    .map((sport) => `
      <button class="radar-item interactive-row" data-sport-detail="${sport.key}" type="button">
        <header><strong>${sport.name}</strong><span>${sport.value}</span></header>
        <div class="progress" style="--value:${sport.value}%"><i></i></div>
      </button>
    `)
    .join("");
}

function renderPreferences() {
  const selected = state.preferences
    .map((id) => DB.schools.find((school) => school.id === id && school.stage === state.profile.stage))
    .filter(Boolean);
  $("#preferenceList").innerHTML = selected.length
    ? selected
        .map((school, index) => `
          <div class="preference-item">
            <button class="preference-main" data-detail="${school.id}" type="button">
              ${schoolLogo(school)}
              <span><strong>${index + 1}. ${school.name}</strong><small>${tierLabel(getSchoolTier(school))} · ${getSchoolProbability(school)}% 概率 · ${[getRegion(school.regionId).name, schoolLocationLabel(school)].filter(Boolean).join(" · ")}</small></span>
            </button>
            <button class="text-button remove-pref" data-remove-pref="${school.id}" type="button">移除</button>
          </div>
        `)
        .join("")
    : `<div class="preference-item"><strong>尚未添加志愿</strong><span>可从院校匹配页面加入学校。</span></div>`;
}

function renderReport() {
  const total = getTotalScore();
  const sport = getSportsScore();
  const schools = getVisibleSchools({ ignoreQuery: true });
  const best = schools[0] || getLocalSchools()[0];
  $("#reportBody").innerHTML = `
    <section class="report-section featured">
      <div>
        <h4>${state.profile.name} 的当前报考画像</h4>
        <p>${getRegion().name}${state.profile.stage} · ${state.profile.examType}。文化课 ${total} 分，体育评分 ${sport}，综合达标率 ${getReadiness()}%。${best ? `最稳妥匹配为 ${best.name}` : "请先选择地区和学校"}。</p>
      </div>
      <button class="glass-button" id="openReportModal" type="button">查看完整建议</button>
    </section>
    <section class="report-section">
      <h4>学业策略</h4>
      <ul>
        <li>按 ${getStageConfig().policy.title} 维护批次、选科和招生类型。</li>
        <li>成绩录入后，系统会重新计算学校梯度和志愿命中率。</li>
        <li>校内位次会参与风险修正，建议接入学生成绩库形成趋势。</li>
      </ul>
    </section>
    <section class="report-section">
      <h4>志愿策略</h4>
      <ul>
        <li>本地区学校优先展示，再通过跨区/全国参考补充选择。</li>
        <li>冲刺学校关注材料门槛，稳妥学校关注计划数和专业限制。</li>
        <li>保底学校不只看分数线，也要检查培养方向是否接受。</li>
      </ul>
    </section>
  `;
}

function renderDataCenter() {
  const groups = DB.dataSources.reduce((acc, source) => {
    acc[source.library] = acc[source.library] || [];
    acc[source.library].push(source);
    return acc;
  }, {});
  const importCards = DB.importStatus
    ? Object.values(DB.importStatus)
        .map((item) => `
          <article class="panel data-card import-card">
            <div class="panel-head">
              <div>
                <p class="eyebrow">Official Import</p>
                <h3>${item.source}</h3>
              </div>
              <span class="pill">${item.total} 所</span>
            </div>
            <p>已导入 ${item.imported} 所，更新已有 ${item.updated} 所。数据发布日期：${item.date}。</p>
          </article>
        `)
        .join("")
    : "";
  $("#dataGrid").innerHTML = `${importCards}${Object.entries(groups)
    .map(([library, sources]) => `
      <article class="panel data-card">
        <div class="panel-head">
          <div>
            <p class="eyebrow">${library}</p>
            <h3>${sources.length} 个接入源</h3>
          </div>
          <span class="pill">${state.syncVersion ? `同步 ${state.syncVersion}` : "待同步"}</span>
        </div>
        <div class="source-list">
          ${sources
            .map((source) => `
              <button class="source-card" data-source="${source.id}" type="button">
                <span class="source-status">${source.status}</span>
                <strong>${source.name}</strong>
                <small>${source.owner}</small>
                <p>${source.updateHint}</p>
              </button>
            `)
            .join("")}
        </div>
      </article>
    `)
    .join("")}`;
}

function openSchoolModal(id) {
  const school = DB.schools.find((item) => item.id === id);
  if (!school) return;
  const probability = getSchoolProbability(school);
  const tier = getSchoolTier(school);
  const sourceIds = school.sourceIds || getRegion(school.regionId).sources;
  openModal(`
    <div class="modal-school-head">
      ${schoolLogo(school, "large-logo")}
      <div>
        <h2 id="modalTitle">${school.name}</h2>
        <p>${[getRegion(school.regionId).name, schoolLocationLabel(school), school.type, state.profile.stage].filter(Boolean).join(" · ")}</p>
      </div>
    </div>
    <p>${school.notes}</p>
    <div class="modal-grid">
      <div class="modal-stat"><span>来源类型</span><strong>${schoolOrigin(school)}</strong></div>
      <div class="modal-stat"><span>匹配梯度</span><strong>${tierLabel(tier)}</strong></div>
      <div class="modal-stat"><span>模拟概率</span><strong>${probability}%</strong></div>
      <div class="modal-stat"><span>参考线</span><strong>${school.line}</strong></div>
      <div class="modal-stat"><span>招生计划</span><strong>${school.seats} 人</strong></div>
    </div>
    <div class="tag-list modal-tags">${school.tags.map((tag) => `<span class="tag">${tag}</span>`).join("")}</div>
    <p><strong>校标说明：</strong>当前为产品样机徽章。正式接入时可在学校招生库中写入官方授权的 <code>officialLogoUrl</code> 自动替换。</p>
    <div class="source-strip">${sourceIds.map((id) => {
      const source = getSource(id);
      return `<button class="source-pill" data-source="${id}" type="button">${source ? source.name : id}</button>`;
    }).join("")}</div>
    <button class="primary-button full" data-modal-pref="${school.id}" type="button">${state.preferences.includes(school.id) ? "移出志愿序列" : "加入志愿序列"}</button>
  `);
}

function openSourceModal(id) {
  const source = getSource(id);
  if (!source) return;
  openModal(`
    <h2 id="modalTitle">${source.name}</h2>
    <p>${source.updateHint}</p>
    <div class="modal-grid">
      <div class="modal-stat"><span>数据库</span><strong>${source.library}</strong></div>
      <div class="modal-stat"><span>维护方</span><strong>${source.owner}</strong></div>
      <div class="modal-stat"><span>状态</span><strong>${source.status}</strong></div>
      <div class="modal-stat"><span>同步批次</span><strong>${state.syncVersion || "待同步"}</strong></div>
    </div>
    ${source.url ? `<a class="primary-button full" href="${source.url}" target="_blank" rel="noopener">打开官方入口</a>` : `<button class="secondary-button full" type="button">等待业务系统接入</button>`}
  `);
}

function openReportModal() {
  openModal(`
    <h2 id="modalTitle">完整成长报告</h2>
    <p>这份报告基于当前本地结构化库生成。正式产品应持续同步各省市考试院、教育部高校名单、阳光高考招生章程、学校年度招生计划与体育评分细则。</p>
    <div class="modal-grid">
      <div class="modal-stat"><span>地区</span><strong>${getRegion().name}</strong></div>
      <div class="modal-stat"><span>学段</span><strong>${state.profile.stage}</strong></div>
      <div class="modal-stat"><span>当前总分</span><strong>${getTotalScore()}</strong></div>
      <div class="modal-stat"><span>体育评分</span><strong>${getSportsScore()}</strong></div>
    </div>
    <p><strong>下一步：</strong>接入学生成绩库后，可以按月生成成绩趋势、同校位次变化、短板科目和志愿风险预警。</p>
  `);
}

function openSportDetail(key) {
  const sport = state.sports.find((item) => item.key === key);
  if (!sport) return;
  const config = getStageConfig();
  openModal(`
    <h2 id="modalTitle">${sport.name}达标分析</h2>
    <p>${getRegion().name}${state.profile.stage}体育评分当前采用${config.sports.sourceStatus || "演示标准"}。${sport.hint}，当前指数 ${sport.value}，权重 ${Math.round(sport.weight * 100)}%。</p>
    <div class="modal-grid">
      <div class="modal-stat"><span>当前项目分</span><strong>${sport.value}</strong></div>
      <div class="modal-stat"><span>项目权重</span><strong>${Math.round(sport.weight * 100)}%</strong></div>
      <div class="modal-stat"><span>评分单位</span><strong>${sport.unit}</strong></div>
      <div class="modal-stat"><span>总体育分</span><strong>${getSportsScore()}</strong></div>
    </div>
    <p><strong>训练建议：</strong>${sport.value >= 88 ? "保持当前强项，转向短板项目补分。" : "优先安排 2 周专项训练，并在成绩库中记录每次测试结果。"}</p>
    <button class="secondary-button full" data-source="sportsStandard" type="button">查看体育评分标准库</button>
  `);
}

function openPolicyDetail(text) {
  const config = getStageConfig();
  openModal(`
    <h2 id="modalTitle">${text}</h2>
    <p>${config.policy.summary}</p>
    <div class="modal-grid">
      <div class="modal-stat"><span>地区</span><strong>${getRegion().name}</strong></div>
      <div class="modal-stat"><span>学段</span><strong>${state.profile.stage}</strong></div>
      <div class="modal-stat"><span>招生类型</span><strong>${state.profile.examType}</strong></div>
      <div class="modal-stat"><span>目标批次</span><strong>${state.profile.batch}</strong></div>
    </div>
    <p><strong>产品动作：</strong>正式接入后，这里会展开对应政策条款、适用条件、材料清单和风险提醒。</p>
  `);
}

function openProfileModal() {
  switchView("profile");
  showToast("已打开档案页，除姓名外均可通过选项选择");
}

function togglePreference(id) {
  if (state.preferences.includes(id)) {
    state.preferences = state.preferences.filter((item) => item !== id);
    showToast("已移出志愿序列");
  } else {
    state.preferences.push(id);
    showToast("已加入志愿序列");
  }
  renderAll();
}

function runSimulation() {
  const selected = state.preferences.map((id) => DB.schools.find((school) => school.id === id)).filter(Boolean);
  if (!selected.length) {
    showToast("请先添加至少一所学校");
    return;
  }
  $("#simStatus").textContent = "模拟中";
  $("#simOutcome").textContent = "正在计算";
  $("#simSummary").textContent = "正在叠加地区、批次、成绩、体育、特长和志愿顺序。";
  $("#simLog").innerHTML = "";

  setTimeout(() => {
    const rows = selected.map((school, index) => ({
      school,
      index,
      probability: clamp(getSchoolProbability(school) - index * 4, 6, 97),
    }));
    const admitted = rows.find((row) => row.probability >= 62) || [...rows].sort((a, b) => b.probability - a.probability)[0];
    $("#simStatus").textContent = "已完成";
    $("#simOutcome").textContent = `最可能录取：${admitted.school.name}`;
    $("#simSummary").textContent = `第 ${admitted.index + 1} 志愿，模拟命中率 ${admitted.probability}%。`;
    $("#simLog").innerHTML = rows
      .map((row) => `
        <button class="log-line" data-detail="${row.school.id}" type="button">第 ${row.index + 1} 志愿 ${row.school.name}：${row.probability}% · ${tierLabel(getSchoolTier(row.school))}</button>
      `)
      .join("");
    showToast("模拟招录完成");
  }, 520);
}

function addAction() {
  state.actions.unshift({
    title: `${getRegion().name}${state.profile.stage}政策核验`,
    detail: "进入数据中心核对官方源、学校招生计划和体育评分标准。",
    done: false,
  });
  renderDashboard();
  showToast("已新增行动项");
}

function handleDocumentClick(event) {
  if (event.target.closest("#openReportModal")) {
    openReportModal();
    return;
  }
  const viewJump = event.target.closest("[data-view-jump]");
  if (viewJump) {
    switchView(viewJump.dataset.viewJump);
    return;
  }
  const detail = event.target.closest("[data-detail]");
  if (detail) {
    openSchoolModal(Number(detail.dataset.detail));
    return;
  }
  const pref = event.target.closest("[data-pref], [data-modal-pref]");
  if (pref) {
    togglePreference(Number(pref.dataset.pref || pref.dataset.modalPref));
    if (pref.dataset.modalPref) closeModal();
    return;
  }
  const source = event.target.closest("[data-source]");
  if (source) {
    openSourceModal(source.dataset.source);
    return;
  }
  const tag = event.target.closest("[data-tag]");
  if (tag) {
    state.query = tag.dataset.tag;
    $("#schoolSearch").value = state.query;
    renderSchoolGrid();
    showToast(`已按“${state.query}”筛选`);
    return;
  }
  const action = event.target.closest("[data-action]");
  if (action) {
    const item = state.actions[Number(action.dataset.action)];
    item.done = !item.done;
    renderDashboard();
    showToast(item.done ? "行动项已标记完成" : "行动项已恢复待办");
    return;
  }
  const sportDetail = event.target.closest("[data-sport-detail]");
  if (sportDetail) {
    openSportDetail(sportDetail.dataset.sportDetail);
    return;
  }
  const policy = event.target.closest("[data-policy]");
  if (policy) {
    openPolicyDetail(policy.dataset.policy);
    return;
  }
  const remove = event.target.closest("[data-remove-pref]");
  if (remove) {
    state.preferences = state.preferences.filter((id) => id !== Number(remove.dataset.removePref));
    renderAll();
    showToast("已从志愿序列移除");
  }
}

function bindEvents() {
  document.addEventListener("click", handleDocumentClick);
  $$(".nav-item").forEach((item) => item.addEventListener("click", () => switchView(item.dataset.view)));
  $("#themeToggle").addEventListener("click", () => {
    document.body.classList.toggle("dense");
    showToast(document.body.classList.contains("dense") ? "已切换为紧凑视觉" : "已切换为沉浸视觉");
  });
  $("#createProfile").addEventListener("click", openProfileModal);
  $("#editProfile").addEventListener("click", openProfileModal);
  $("#quickScore").addEventListener("click", () => switchView("score"));
  $("#openDataModal").addEventListener("click", () => switchView("data"));
  $("#modalClose").addEventListener("click", closeModal);
  $("#modalBackdrop").addEventListener("click", (event) => {
    if (event.target.id === "modalBackdrop") closeModal();
  });
  $("#addAction").addEventListener("click", addAction);
  $("#fillSample").addEventListener("click", () => {
    state.subjects = copySubjects().map((subject, index) => ({ ...subject, score: Math.min(subject.max, subject.score + [5, 4, 4, 6, 3, 2][index % 6]) }));
    renderAll();
    showToast("已填入本地区高分样例");
  });
  $("#profileForm").addEventListener("change", (event) => {
    const { name, value } = event.target;
    if (!name) return;
    const resetAcademic = name === "regionId" || name === "stage";
    state.profile[name] = value;
    if (name === "regionId") state.schoolRegion = "local";
    applyProfileDefaults({ resetAcademic });
    renderAll();
  });
  $("#profileForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const previousRegion = state.profile.regionId;
    const previousStage = state.profile.stage;
    Object.keys(state.profile).forEach((key) => {
      if (data.has(key)) state.profile[key] = data.get(key);
    });
    applyProfileDefaults({ resetAcademic: previousRegion !== state.profile.regionId || previousStage !== state.profile.stage });
    renderAll();
    showToast("档案已保存并重新匹配");
  });
  $$(".segment").forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      $$(".segment").forEach((item) => item.classList.toggle("active", item === button));
      renderSchoolGrid();
    });
  });
  $("#schoolSearch").addEventListener("input", (event) => {
    state.query = event.target.value;
    renderSchoolGrid();
  });
  $("#schoolRegionSelect").addEventListener("change", (event) => {
    state.schoolRegion = event.target.value;
    renderAll();
  });
  $("#includeNational").addEventListener("change", (event) => {
    state.includeNational = event.target.checked;
    renderAll();
  });
  $("#runSimulation").addEventListener("click", runSimulation);
  $("#generateReport").addEventListener("click", () => {
    renderReport();
    openReportModal();
    showToast("报告已生成");
  });
  $("#syncData").addEventListener("click", () => {
    state.syncVersion += 1;
    renderDataCenter();
    showToast("已完成一次模拟同步，正式版将调用官方源或人工导入任务");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModal();
  });
}

function renderAll() {
  renderProfile();
  renderSubjects();
  renderSports();
  renderDashboard();
  renderScoreSummary();
  renderSchoolGrid();
  renderSportsSummary();
  renderPreferences();
  renderReport();
  renderDataCenter();
}

applyProfileDefaults({ resetAcademic: true });
bindEvents();
renderAll();
