/* ==========================================================================
   MaaşAkışı - 2. İskelet: Opsiyonel "Kendi Yapay Zekanı Bağla" (BYOK) Katmanı
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const DEFAULT_MODELS = {
    gemini: 'gemini-2.5-flash',
    openai: 'gpt-4o-mini',
    custom: 'gpt-4o-mini',
  };

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

  async function callAiProvider(config, systemPrompt, userPrompt) {
    const apiKey = (config.apiKey || '').trim();
    if (!apiKey) {
      throw new Error(tt('ai.errNoKey'));
    }

    const provider = config.provider || 'gemini';
    const model = (config.model || DEFAULT_MODELS[provider] || 'gemini-2.5-flash').trim();

    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = (errData.error && errData.error.message) || `HTTP ${res.status}`;
        throw new Error(tt('ai.errGeminiFail', { msg }));
      }
      const data = await res.json();
      const text =
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts
          ? data.candidates[0].content.parts.map((p) => p.text || '').join('')
          : '';
      if (!text) throw new Error(tt('ai.errEmptyReply'));
      return text.trim();
    }

    // OpenAI veya OpenAI-uyumlu özel uç nokta
    const endpoint =
      provider === 'custom' && (config.customEndpoint || '').trim()
        ? config.customEndpoint.trim()
        : 'https://api.openai.com/v1/chat/completions';

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = (errData.error && errData.error.message) || `HTTP ${res.status}`;
      throw new Error(tt('ai.errServiceFail', { msg }));
    }

    const data = await res.json();
    const text =
      data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : '';
    if (!text) throw new Error(tt('ai.errEmptyReply'));
    return String(text).trim();
  }

  function formatVisionError(status, rawMsg, provider, model) {
    const low = String(rawMsg || '').toLowerCase();
    if (status === 401 || status === 403 || /api key|invalid|unauthorized|permission/.test(low)) {
      return tt('ai.errVisionAuth');
    }
    if (status === 429 || /quota|rate limit|resource_exhausted/.test(low)) {
      return tt('ai.errVisionQuota');
    }
    if (/image|vision|multimodal|not support|unsupported|inline_data|image_url/.test(low)) {
      return tt('ai.errVisionUnsupported', { model });
    }
    const provLabel = provider === 'gemini' ? 'Gemini' : tt('ai.provGenericLabel');
    return tt('ai.errVisionFail', { provider: provLabel, detail: rawMsg ? ' (' + rawMsg + ')' : '' });
  }

  async function callAiProviderWithImage(config, systemPrompt, userPrompt, base64Jpeg) {
    const apiKey = (config && config.apiKey ? config.apiKey : '').trim();
    if (!apiKey) {
      throw new Error(tt('ai.errVisionNeedKey'));
    }

    const provider = (config && config.provider) || 'gemini';
    const model = ((config && config.model) || DEFAULT_MODELS[provider] || 'gemini-2.5-flash').trim();

    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [
            {
              role: 'user',
              parts: [
                { text: userPrompt },
                { inlineData: { mimeType: 'image/jpeg', data: base64Jpeg } },
              ],
            },
          ],
          generationConfig: { temperature: 0.1 },
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = (errData.error && errData.error.message) || `HTTP ${res.status}`;
        throw new Error(formatVisionError(res.status, msg, provider, model));
      }
      const data = await res.json();
      const text =
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts
          ? data.candidates[0].content.parts.map((p) => p.text || '').join('')
          : '';
      if (!text) throw new Error(tt('ai.errVisionEmpty'));
      return text.trim();
    }

    // OpenAI veya OpenAI-uyumlu özel uç nokta (Vision)
    const endpoint =
      provider === 'custom' && (config.customEndpoint || '').trim()
        ? config.customEndpoint.trim()
        : 'https://api.openai.com/v1/chat/completions';

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: userPrompt },
              { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + base64Jpeg } },
            ],
          },
        ],
        temperature: 0.1,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = (errData.error && errData.error.message) || `HTTP ${res.status}`;
      throw new Error(formatVisionError(res.status, msg, provider, model));
    }

    const data = await res.json();
    const text =
      data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : '';
    if (!text) throw new Error(tt('ai.errVisionEmpty'));
    return String(text).trim();
  }

  App.Features = App.Features || {};
  App.Features.AiAssistantModule = { callAiProvider, callAiProviderWithImage };
})(window);
