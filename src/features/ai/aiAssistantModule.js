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

  async function callAiProvider(config, systemPrompt, userPrompt) {
    const apiKey = (config.apiKey || '').trim();
    if (!apiKey) {
      throw new Error('Henüz bir API anahtarı girilmedi. Lütfen yukarıdan kendi anahtarınızı kaydedin.');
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
        throw new Error('Gemini servisi yanıt vermedi: ' + msg);
      }
      const data = await res.json();
      const text =
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts
          ? data.candidates[0].content.parts.map((p) => p.text || '').join('')
          : '';
      if (!text) throw new Error('Yapay zekadan boş yanıt döndü.');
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
      throw new Error('Servis yanıt vermedi: ' + msg);
    }

    const data = await res.json();
    const text =
      data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : '';
    if (!text) throw new Error('Yapay zekadan boş yanıt döndü.');
    return String(text).trim();
  }

  function formatVisionError(status, rawMsg, provider, model) {
    const low = String(rawMsg || '').toLowerCase();
    if (status === 401 || status === 403 || /api key|invalid|unauthorized|permission/.test(low)) {
      return 'API anahtarı geçersiz veya yetkisiz görünüyor. ✨ Asistan içinden anahtarını kontrol edebilirsin.';
    }
    if (status === 429 || /quota|rate limit|resource_exhausted/.test(low)) {
      return 'API kullanım kotasına ulaşıldı. Bir süre sonra tekrar deneyebilir veya modelini değiştirebilirsin.';
    }
    if (/image|vision|multimodal|not support|unsupported|inline_data|image_url/.test(low)) {
      return `Seçili model (${model}) görsel okuma desteklemiyor olabilir. Gemini 2.5 Flash veya GPT-4o-mini gibi görsel destekli bir model seçebilirsin.`;
    }
    const provLabel = provider === 'gemini' ? 'Gemini' : 'Yapay zeka servisi';
    return `${provLabel} görseli okuyamadı${rawMsg ? ' (' + rawMsg + ')' : ''}.`;
  }

  async function callAiProviderWithImage(config, systemPrompt, userPrompt, base64Jpeg) {
    const apiKey = (config && config.apiKey ? config.apiKey : '').trim();
    if (!apiKey) {
      throw new Error('Fiş/dekont okumak için önce ✨ Asistan içinden kendi API anahtarını eklemelisin.');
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
      if (!text) throw new Error('Yapay zeka görselden okunabilir bir veri döndüremedi.');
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
    if (!text) throw new Error('Yapay zeka görselden okunabilir bir veri döndüremedi.');
    return String(text).trim();
  }

  App.Features = App.Features || {};
  App.Features.AiAssistantModule = { callAiProvider, callAiProviderWithImage };
})(window);
