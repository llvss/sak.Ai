import { t } from '../lib/i18n.js';

export default function TermsScreen() {
  return (
    <section id="screen-terms" className="screen narrow prose" aria-labelledby="h-terms">
      <h1 id="h-terms" tabIndex={-1}>Terms and Conditions</h1>
      <p>{t('Ang SakAi ay pantulong lamang. Hindi nito pinapalitan ang sariling ingat, ang tungkod, o ang tulong ng ibang tao.')}</p>
      <h2>Privacy</h2>
      <p>{t('Lahat ng AI ay tumatakbo sa telepono mo. Walang video o larawan na ipinapadala sa server. Ang mga ruta at activity ay nasa telepono lang. Kapag ikaw mismo ang nag-text sa pamilya, ang SMS app mo ang magpapadala.')}</p>
      <h2>{t('Email sa emergency contact')}</h2>
      <p>{t('Kapag may emergency contact email ka, ipinapadala ng SakAi ang lokasyon mo, ang sasakyan at ang pupuntahan mo sa email na iyon gamit ang FormSubmit, isang libreng serbisyo ng email. Isang beses munang kukumpirmahin ng contact ang unang email. Puwede itong i-off sa Settings.')}</p>
      <h2>{t('Kapag hindi sigurado')}</h2>
      <p>{t('Puwedeng magkamali ang pagbasa ng karatula, lalo na sa gabi, sa ulan o sa sirang pintura. Kapag hindi sigurado ang SakAi, sasabihin nito iyon. Magtanong sa pinto bago sumakay.')}</p>
      <h2>{t('Mapa')}</h2>
      <p>{t('Ang mapa ay galing sa OpenStreetMap contributors. Kailangan ng internet para sa mapa; gumagana ang paghahanap ng sasakyan kahit walang internet pagkatapos ng unang gamit.')}</p>
      <h2>{t('Libre')}</h2>
      <p>{t('Walang bayad, walang account, at walang API key. Open-source ang mga ginamit na library (TensorFlow.js, COCO-SSD, Tesseract.js, Leaflet).')}</p>
    </section>
  );
}
