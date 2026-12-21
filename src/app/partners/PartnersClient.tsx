"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Locale } from "@/lib/i18n";
import { tStr } from "@/lib/i18nEngine";
import { submitPartnerApplication } from "@/app/actions/publicWindow";

const SPECIALTIES = [
  { id: "all", labelEn: "All specialties", labelEs: "Todas las especialidades", noteEn: "Paediatricians, midwives, physios, lactation and sleep consultants — the people mothers in our community go back to and pass on to each other. Each one is checked by our team before they appear here.", noteEs: "Pediatras, comadronas, fisios, asesoras de lactancia y sueño — verificadas por nuestro equipo." },
  { id: "doctors", labelEn: "Doctors", labelEs: "Médicos", noteEn: "Paediatricians, gynaecologists and family doctors.", noteEs: "Pediatras, ginecólogas y médicas de familia." },
  { id: "birth", labelEn: "Pregnancy & birth", labelEs: "Embarazo y parto", noteEn: "Midwives and doulas, before and after birth.", noteEs: "Comadronas y doulas, antes y después del parto." },
  { id: "body", labelEn: "Body & recovery", labelEs: "Cuerpo y recuperación", noteEn: "Pelvic-floor physios, osteopaths, postnatal movement.", noteEs: "Fisioterapeutas de suelo pélvico, osteópatas, movimiento posparto." },
  { id: "feeding", labelEn: "Feeding & sleep", labelEs: "Lactancia y sueño", noteEn: "Lactation (IBCLC) and infant-sleep consultants.", noteEs: "Asesoras de lactancia (IBCLC) y consultoras de sueño infantil." },
  { id: "mind", labelEn: "Mind & wellbeing", labelEs: "Mente y bienestar", noteEn: "Perinatal psychologists and therapists.", noteEs: "Psicólogas perinatales y terapeutas." },
  { id: "child", labelEn: "Child development", labelEs: "Desarrollo infantil", noteEn: "Speech therapists, early-years and child psychologists.", noteEs: "Logopedas, especialistas en atención temprana y psicología infantil." },
  { id: "treat", labelEn: "Treat yourself", labelEs: "Cuídate a ti", noteEn: "Facials, massage, hair and other one-to-one care — with an offer for mothers.", noteEs: "Faciales, masajes, peluquería y otros cuidados individuales — con ventajas para socias." },
];

const APPLY_STRINGS = {
  en: {
    heading: 'Want to partner with us?',
    sub: "We're always looking for specialists our members will love. Tell us about your business below.",
    nameLabel: 'Your name', businessLabel: 'Business / studio name',
    categoryLabel: 'What you do', categoryPlaceholder: 'e.g. pelvic-floor physiotherapy, family café, baby swim school', emailLabel: 'Email', websiteLabel: 'Website (optional)',
    messageLabel: 'Tell us about what you offer',
    required: 'Please fill in your name, business name, and email to continue.',
    submitLabel: 'Send application',
    confirmTitle: 'Thank you!',
    confirmBody: "We've received your application and will be in touch within a few days."
  },
  es: {
    heading: '¿Quieres ser partner?',
    sub: 'Siempre buscamos especialistas que nuestras socias van a adorar. Cuéntanos sobre tu negocio.',
    nameLabel: 'Tu nombre', businessLabel: 'Nombre del negocio / estudio',
    categoryLabel: 'A qué te dedicas', categoryPlaceholder: 'ej. fisioterapia de suelo pélvico, café familiar, escuela de natación para bebés', emailLabel: 'Correo electrónico', websiteLabel: 'Sitio web (opcional)',
    messageLabel: 'Cuéntanos qué ofreces',
    required: 'Completa tu nombre, el nombre del negocio y tu correo para continuar.',
    submitLabel: 'Enviar solicitud',
    confirmTitle: '¡Gracias!',
    confirmBody: 'Hemos recibido tu solicitud y te contactaremos en los próximos días.'
  }
};

export default function PartnersClient({ initialPartners }: { initialPartners: any[] }) {
  const [lang, setLang] = useState<Locale>("en");
  const [activeUmbrella, setActiveUmbrella] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const partners = initialPartners || [];

  const [formName, setFormName] = useState("");
  const [formBusiness, setFormBusiness] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formWebsite, setFormWebsite] = useState("");
  const [formMessage, setFormMessage] = useState("");
  const [formTouched, setFormTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isFormValid = () => {
    return formName.trim().length > 0 && formBusiness.trim().length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formEmail);
  };

  const submitForm = async () => {
    if (!isFormValid()) {
      setFormTouched(true);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const res = await submitPartnerApplication({
      name: formName,
      business: formBusiness,
      category: formCategory,
      email: formEmail,
      website: formWebsite,
      message: formMessage,
    });
    setSubmitting(false);
    if (res.success) {
      setSubmitted(true);
    } else {
      setFormError(res.error || (lang === "fr" ? "Une erreur est survenue. Veuillez réessayer." : lang === "es" ? "Algo falló. Por favor inténtalo de nuevo." : "Something went wrong. Please try again."));
    }
  };

  const t = lang === "en" ? APPLY_STRINGS.en : APPLY_STRINGS.es;

  useEffect(() => {
    const updateLang = () => {
      const saved = localStorage.getItem("site_language") || localStorage.getItem("tm_lang");
      if (saved === "es" || saved === "fr" || saved === "en") setLang(saved as Locale);
    };
    updateLang();
    window.addEventListener("tm_lang_change", updateLang);
    return () => window.removeEventListener("tm_lang_change", updateLang);
  }, []);

  const activeObj = SPECIALTIES.find((u) => u.id === activeUmbrella) || SPECIALTIES[0];
  const visiblePartners = activeUmbrella === "all" ? partners : partners.filter((p) => {
    const pu = (p.umbrella || "").toLowerCase();
    if (activeUmbrella === "wellness") return pu.includes("wellness");
    if (activeUmbrella === "expert") return pu.includes("expert") || pu.includes("care") || pu.includes("support");
    if (activeUmbrella === "child") return pu.includes("child") || pu.includes("baby");
    if (activeUmbrella === "places") return pu.includes("place") || pu.includes("food") || pu.includes("hospitality");
    if (activeUmbrella === "brands") return pu.includes("brand") || pu.includes("retail");
    return false;
  });

  return (
    <div style={{ backgroundColor: "var(--color-bg)", minHeight: "100vh", padding: "clamp(48px, 6vw, 88px) clamp(24px, 5vw, 64px)" }}>
      <div style={{ maxWidth: "1160px", margin: "0 auto" }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "34px" }}>
          <div
            style={{
              fontFamily: "var(--font-heading)",
              fontWeight: 600,
              fontSize: "13px",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "var(--color-accent, #7b1f2c)",
              marginBottom: "12px",
            }}
          >
            {lang === "es" ? "RECOMENDADO POR MADRES" : "RECOMMENDED BY MOTHERS"}
          </div>
          <h1
            style={{
              fontFamily: "var(--font-heading)",
              fontSize: "clamp(32px, 4.4vw, 52px)",
              lineHeight: 1.1,
              marginBottom: "16px",
            }}
          >
            {lang === "es"
              ? "Las profesionales en las que confían las madres."
              : "The professionals mothers trust."}
          </h1>
          <p style={{ fontSize: "16.5px", lineHeight: 1.65, color: "rgba(57, 41, 42, 0.72)", maxWidth: "64ch", margin: "0 auto 10px auto" }}>
            {lang === "es"
              ? "Pediatras, comadronas, fisios, asesoras de lactancia y sueño — las personas a las que las madres de nuestra comunidad acuden y se recomiendan entre sí. Cada una está verificada por nuestro equipo antes de aparecer aquí."
              : "Paediatricians, midwives, physios, lactation and sleep consultants — the people mothers in our community go back to and pass on to each other. Each one is checked by our team before they appear here."}
          </p>
          <p style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.66)", maxWidth: "64ch", margin: "0 auto" }}>
            {lang === "es"
              ? "Contactas con ellas directamente. Una recomendación no constituye consejo médico; en caso de urgencia llama al 112."
              : "You contact them directly. A recommendation is not medical advice; in an emergency call 112."}
          </p>
        </div>

        {/* Umbrella Filter Chips */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", justifyContent: "center", marginBottom: "16px" }}>
          {SPECIALTIES.map((u) => {
            const isSelected = activeUmbrella === u.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => setActiveUmbrella(u.id)}
                style={{
                  border: isSelected ? "1px solid var(--color-accent)" : "1px solid rgba(57, 41, 42, 0.22)",
                  color: isSelected ? "var(--color-accent)" : "var(--color-text)",
                  backgroundColor: isSelected ? "rgba(123, 31, 44, 0.08)" : "transparent",
                  padding: "9px 18px",
                  borderRadius: "20px",
                  fontSize: "13.5px",
                  fontFamily: "var(--font-body)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {tStr(u.labelEn, lang)}
              </button>
            );
          })}
        </div>

        <p style={{ textAlign: "center", fontSize: "13.5px", lineHeight: 1.6, color: "rgba(57,41,42,0.6)", margin: "0 auto clamp(32px, 4vw, 48px) auto", maxWidth: "600px" }}>
          {tStr(activeObj.noteEn, lang)}
        </p>

        {/* Partners Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "24px", marginBottom: "64px" }}>
          {visiblePartners.map((partner) => {
            let websiteDisplay = partner.links?.website || "";
            if (!websiteDisplay && partner.links?.instagram) websiteDisplay = "Instagram";
            
            const linkUrl = partner.links?.website ? (partner.links.website.startsWith('http') ? partner.links.website : `https://${partner.links.website}`) : (partner.links?.instagram ? `https://instagram.com/${partner.links.instagram.replace('@','')}` : "");
            const websiteLabel = partner.links?.website ? partner.links.website.replace(/^https?:\/\/(www\.)?/, '') : (partner.links?.instagram || "");

            return (
              <div
                key={partner.id}
                style={{
                  border: "1px solid rgba(57, 41, 42, 0.16)",
                  borderRadius: "8px",
                  padding: "26px 24px",
                  backgroundColor: "#fff",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <span
                    style={{
                      fontSize: "11px",
                      letterSpacing: "0.04em",
                      color: "var(--color-accent)",
                      border: "1px solid rgba(123, 31, 44, 0.3)",
                      borderRadius: "10px",
                      padding: "3px 10px",
                      lineHeight: 1.4,
                    }}
                  >
                    {partner.specialty}
                  </span>
                  {partner.tier === "partner" && (
                    <span
                      style={{
                        fontSize: "10.5px",
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        color: "var(--color-accent)",
                        backgroundColor: "rgba(123, 31, 44, 0.08)",
                        borderRadius: "10px",
                        padding: "3px 8px",
                        fontWeight: 600,
                        lineHeight: 1.4,
                      }}
                    >
                      Partner
                    </span>
                  )}
                </div>

                <h3 style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "20px", margin: 0 }}>
                  {partner.name}
                </h3>

                <p style={{ fontSize: "14px", lineHeight: "1.55", color: "rgba(57, 41, 42, 0.7)", margin: 0, flex: 1, whiteSpace: "pre-wrap" }}>
                  {partner.description}
                </p>

                <div style={{ borderTop: "1px solid rgba(86, 139, 5, 0.25)", paddingTop: "10px" }}>
                  <span style={{ fontSize: "10.5px", letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--color-accent-2)", fontWeight: 600 }}>
                    {lang === "fr" ? "Avantage membre" : lang === "es" ? "Beneficio para socias" : "Member benefit"}
                  </span>
                  <p style={{ fontSize: "13.5px", lineHeight: "1.5", color: "var(--color-text)", margin: "4px 0 0", fontWeight: 600 }}>
                    {partner.offerForMembers}
                  </p>
                  {partner.discountCode && (
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "6px" }}>
                      <span style={{ fontSize: "12px", color: "rgba(57,41,42,0.8)", fontFamily: "monospace", backgroundColor: "#f5f0ea", padding: "2px 6px", borderRadius: "4px", border: "1px solid rgba(57,41,42,0.12)" }}>
                        {partner.discountCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (navigator.clipboard) {
                            navigator.clipboard.writeText(partner.discountCode);
                            setCopiedId(partner.id);
                            setTimeout(() => setCopiedId(null), 2000);
                          }
                        }}
                        style={{
                          fontSize: "12px",
                          background: "none",
                          border: "none",
                          color: copiedId === partner.id ? "#3b5e04" : "var(--color-accent)",
                          cursor: "pointer",
                          textDecoration: "underline",
                          padding: 0,
                          fontWeight: 500,
                        }}
                      >
                        {copiedId === partner.id
                          ? (lang === "es" ? "¡Copiado!" : lang === "fr" ? "Copié !" : "Copied!")
                          : (lang === "es" ? "Copiar código" : lang === "fr" ? "Copier le code" : "Copy code")}
                      </button>
                    </div>
                  )}
                </div>

                {(partner.bookingUrl || linkUrl) && (
                  <a
                    href={partner.bookingUrl || linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: "13.5px", color: "var(--color-accent)", fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "4px", marginTop: "4px" }}
                  >
                    {lang === "es" ? "Reservar con ellas →" : lang === "fr" ? "Réserver avec elles →" : "Book with them →"}
                  </a>
                )}
              </div>
            );
          })}
          
          {visiblePartners.length === 0 && (
            <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "40px", color: "rgba(57,41,42,0.6)" }}>
              No partners found in this category yet.
            </div>
          )}
        </div>
      </div>

      {/* Partner Application Form */}
      <section style={{ maxWidth: "640px", margin: "0 auto", padding: "0 clamp(24px, 5vw, 64px) clamp(64px, 8vw, 104px)" }}>
        <div style={{ borderTop: "1px solid rgba(57, 41, 42, 0.16)", paddingTop: "clamp(40px, 6vw, 56px)", textAlign: "center", marginBottom: "32px" }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontWeight: 400, fontSize: "clamp(26px, 3.6vw, 34px)", margin: "0 0 12px" }}>
            {t.heading}
          </h2>
          <p style={{ fontSize: "15px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.68)", margin: 0 }}>
            {t.sub}
          </p>
        </div>

        {!submitted ? (
          <div style={{ border: "1px solid rgba(57, 41, 42, 0.18)", borderRadius: "8px", padding: "clamp(28px, 5vw, 40px)", backgroundColor: "#f8efe2", display: "flex", flexDirection: "column", gap: "16px" }}>
            {formError && (
              <div style={{ backgroundColor: "rgba(153,56,66,0.08)", border: "1px solid rgba(153,56,66,0.3)", color: "#993842", padding: "10px 14px", borderRadius: "4px", fontSize: "14px" }}>
                {formError}
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "13px", marginBottom: "6px" }}>
                  {t.nameLabel}
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(57, 41, 42, 0.25)", borderRadius: "4px", padding: "11px 14px", fontFamily: "var(--font-body)", fontSize: "15px", backgroundColor: "#fff" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "13px", marginBottom: "6px" }}>
                  {t.businessLabel}
                </label>
                <input
                  type="text"
                  value={formBusiness}
                  onChange={(e) => setFormBusiness(e.target.value)}
                  style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(57, 41, 42, 0.25)", borderRadius: "4px", padding: "11px 14px", fontFamily: "var(--font-body)", fontSize: "15px", backgroundColor: "#fff" }}
                />
              </div>
            </div>
            
            <div>
              <label style={{ display: "block", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "13px", marginBottom: "6px" }}>
                {t.categoryLabel}
              </label>
              <input
                type="text"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                placeholder={t.categoryPlaceholder}
                style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(57, 41, 42, 0.25)", borderRadius: "4px", padding: "11px 14px", fontFamily: "var(--font-body)", fontSize: "15px", backgroundColor: "#f8efe2" }}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "13px", marginBottom: "6px" }}>
                  {t.emailLabel}
                </label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="you@business.com"
                  style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(57, 41, 42, 0.25)", borderRadius: "4px", padding: "11px 14px", fontFamily: "var(--font-body)", fontSize: "15px", backgroundColor: "#fff" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "13px", marginBottom: "6px" }}>
                  {t.websiteLabel}
                </label>
                <input
                  type="text"
                  value={formWebsite}
                  onChange={(e) => setFormWebsite(e.target.value)}
                  placeholder="yourbusiness.com"
                  style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(57, 41, 42, 0.25)", borderRadius: "4px", padding: "11px 14px", fontFamily: "var(--font-body)", fontSize: "15px", backgroundColor: "#fff" }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "13px", marginBottom: "6px" }}>
                {t.messageLabel}
              </label>
              <textarea
                value={formMessage}
                onChange={(e) => setFormMessage(e.target.value)}
                rows={4}
                style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(57, 41, 42, 0.25)", borderRadius: "4px", padding: "11px 14px", fontFamily: "var(--font-body)", fontSize: "15px", backgroundColor: "#fff", resize: "vertical" }}
              />
            </div>

            {formTouched && !isFormValid() && (
              <p style={{ fontSize: "12.5px", color: "#993842", margin: 0 }}>
                {t.required}
              </p>
            )}

            <button
              type="button"
              onClick={submitForm}
              disabled={submitting}
              style={{ border: "1px solid var(--color-accent)", color: "var(--color-accent)", padding: "13px 26px", borderRadius: "4px", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "15px", backgroundColor: "transparent", cursor: submitting ? "wait" : "pointer", alignSelf: "flex-start", transition: "background 0.15s ease", opacity: submitting ? 0.7 : 1 }}
              onMouseEnter={(e) => (e.target as HTMLElement).style.backgroundColor = "rgba(123, 31, 44, 0.1)"}
              onMouseLeave={(e) => (e.target as HTMLElement).style.backgroundColor = "transparent"}
            >
              {submitting ? "Sending..." : t.submitLabel}
            </button>
          </div>
        ) : (
          <div style={{ border: "1px solid var(--color-accent)", borderRadius: "8px", padding: "clamp(32px, 5vw, 44px)", backgroundColor: "#f8efe2", textAlign: "center" }}>
            <div style={{ color: "#568b05", marginBottom: "14px" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" width="30" height="30" style={{ margin: "0 auto", display: "block" }}>
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <h3 style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "22px", margin: "0 0 10px" }}>
              {t.confirmTitle}
            </h3>
            <p style={{ fontSize: "14.5px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.7)", margin: 0 }}>
              {t.confirmBody}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
