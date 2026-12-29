// Places inside the big cities, by district, for reading addresses: "Name=বাংলা", other spellings
// after "/". A star marks a police thana. Thanas are from the metropolitan lists of Bangladesh Police
// (police.portal.gov.bd, read in December 2026), with the city stations of Gazipur and Narayanganj
// added by hand. The other places are well-known neighbourhoods, also added by hand: this is not a
// complete list, and no official body has checked it.

export const CITY_AREA_ROWS: Readonly<Record<string, string>> = {
  Dhaka:
    "*Adabor=আদাবর,*Badda=বাড্ডা,*Banani=বনানী,*Bangshal=বংশাল,*Bhashantek=ভাষানটেক,*Cantonment=ক্যান্টনমেন্ট/সেনানিবাস," +
    "*Chawkbazar/Chawk Bazar=চকবাজার,*Dakshinkhan=দক্ষিণখান,*Darus Salam=দারুস সালাম,*Demra=ডেমরা,*Dhanmondi/Dhanmandi=ধানমন্ডি/ধানমণ্ডি," +
    "*Gandaria=গেন্ডারিয়া,*Gulshan=গুলশান,*Hatirjheel=হাতিরঝিল,*Hazaribagh=হাজারীবাগ,*Jatrabari=যাত্রাবাড়ী,*Kadamtali=কদমতলী," +
    "*Kafrul=কাফরুল,*Kalabagan=কলাবাগান,*Kamrangirchar=কামরাঙ্গীরচর,*Khilgaon=খিলগাঁও,*Khilkhet=খিলক্ষেত,*Kotwali=কোতোয়ালী," +
    "*Lalbagh=লালবাগ,*Mirpur=মিরপুর,*Mohammadpur=মোহাম্মদপুর,*Motijheel=মতিঝিল,*Mugda=মুগদা/মুগদাপাড়া,*New Market=নিউ মার্কেট," +
    "*Pallabi=পল্লবী,*Paltan/Naya Paltan/Purana Paltan=পল্টন/নয়াপল্টন/পুরানা পল্টন,*Ramna=রমনা,*Rampura=রামপুরা,*Rupnagar=রূপনগর,*Sabujbagh=সবুজবাগ,*Shah Ali=শাহ আলী," +
    "*Shahbagh=শাহবাগ,*Shahjahanpur=শাহজাহানপুর,*Sher-e-Bangla Nagar=শেরেবাংলা নগর,*Shyampur=শ্যামপুর,*Sutrapur=সূত্রাপুর," +
    "*Tejgaon=তেজগাঁও,*Turag=তুরাগ,*Uttar Khan=উত্তরখান,*Uttara=উত্তরা,*Vatara=ভাটারা,*Wari=ওয়ারী,*Ashulia=আশুলিয়া," +
    "Agargaon=আগারগাঁও,Azimpur=আজিমপুর,Bakshi Bazar=বকশীবাজার,Banasree=বনশ্রী,Bangla Motor=বাংলামোটর,Baridhara=বারিধারা," +
    "Basabo=বাসাবো,Bashundhara=বসুন্ধরা,Elephant Road=এলিফ্যান্ট রোড,Eskaton=ইস্কাটন,Farmgate=ফার্মগেট,Gabtoli=গাবতলী,Goran=গোড়ান," +
    "Green Road=গ্রিন রোড,Hatirpool=হাতিরপুল,Hemayetpur=হেমায়েতপুর,Jigatola/Zigatola=জিগাতলা/ঝিগাতলা,Kakrail=কাকরাইল,Kallyanpur=কল্যাণপুর," +
    "Kalachandpur=কালাচাঁদপুর,Karwan Bazar/Kawran Bazar=কারওয়ান বাজার/কাওরান বাজার,Kathalbagan=কাঁঠালবাগান,Kazipara=কাজীপাড়া," +
    "Kuril=কুড়িল,Lalmatia=লালমাটিয়া,Malibagh=মালিবাগ,Manda=মান্ডা,Maniknagar=মানিকনগর,Matikata=মাটিকাটা,Meradia=মেরাদিয়া," +
    "Moghbazar=মগবাজার,Mohakhali=মহাখালী,Monipuripara=মনিপুরীপাড়া,Nakhalpara=নাখালপাড়া,Narinda=নারিন্দা,Niketan=নিকেতন," +
    "Nikunja=নিকুঞ্জ,Nilkhet=নীলক্ষেত,Palashi=পলাশী,Panthapath=পান্থপথ,Postogola=পোস্তগোলা,Rayer Bazar=রায়েরবাজার,Rayerbag=রায়েরবাগ," +
    "Segunbagicha=সেগুনবাগিচা,Shantinagar=শান্তিনগর,Shewrapara=শেওড়াপাড়া,Shonir Akhra=শনির আখড়া,Shyamoli=শ্যামলী," +
    "Siddheswari=সিদ্ধেশ্বরী,Tikatuli=টিকাটুলী",
  Chattogram:
    "*Akbar Shah=আকবর শাহ,*Bakalia=বাকলিয়া,*Bandar=বন্দর,*Bayezid Bostami/Bayezid=বায়েজিদ বোস্তামী/বায়েজিদ,*Chandgaon=চান্দগাঁও," +
    "*Chawkbazar/Chawk Bazar=চকবাজার,*Double Mooring=ডবলমুরিং,*EPZ=ইপিজেড,*Halishahar=হালিশহর,*Khulshi=খুলশী,*Kotwali=কোতোয়ালী," +
    "*Pahartali=পাহাড়তলী,*Panchlaish=পাঁচলাইশ,*Patenga=পতেঙ্গা,*Sadarghat=সদরঘাট,Agrabad=আগ্রাবাদ,Andarkilla=আন্দরকিল্লা," +
    "Bahaddarhat=বহদ্দারহাট,Dewanhat=দেওয়ানহাট,GEC=জিইসি,Jamal Khan=জামাল খান,Kazir Dewri=কাজীর দেউড়ি,Lalkhan Bazar=লালখান বাজার," +
    "Muradpur=মুরাদপুর,Nasirabad=নাসিরাবাদ,Oxygen=অক্সিজেন,Sholoshahar=ষোলশহর",
  Khulna:
    "*Aranghata=আড়ংঘাটা,*Daulatpur=দৌলতপুর,*Harintana=হরিণটানা,*Khalishpur=খালিশপুর,*Khan Jahan Ali=খান জাহান আলী," +
    "*Khulna Sadar=খুলনা সদর,*Labanchara=লবণচরা,*Sonadanga=সোনাডাঙ্গা,Boyra=বয়রা,Gollamari=গল্লামারী",
  Rajshahi:
    "*Boalia=বোয়ালিয়া,*Motihar=মতিহার,*Rajpara=রাজপাড়া,*Shah Makhdum=শাহ মখদুম,Kazla=কাজলা,Shaheb Bazar=সাহেব বাজার,Talaimari=তালাইমারী",
  Sylhet:
    "*Jalalabad=জালালাবাদ,*Kotwali=কোতোয়ালী,*Moglabazar=মোগলাবাজার,*Shah Paran=শাহ পরান,Amberkhana=আম্বরখানা,Shibganj=শিবগঞ্জ," +
    "Subid Bazar=সুবিদ বাজার,Tilagor=টিলাগড়,Uposhohor=উপশহর,Zindabazar=জিন্দাবাজার",
  Barishal:
    "*Bandar=বন্দর,*Kaunia=কাউনিয়া,*Kotwali=কোতোয়ালী,Nathullabad=নথুল্লাবাদ,Rupatali=রূপাতলী",
  Gazipur:
    "*Gacha=গাছা,*Joydebpur=জয়দেবপুর,*Kashimpur=কাশিমপুর,*Konabari=কোনাবাড়ী,*Tongi=টঙ্গী,Board Bazar=বোর্ড বাজার",
  Narayanganj: "*Fatullah=ফতুল্লা,*Siddhirganj=সিদ্ধিরগঞ্জ,Chashara=চাষাঢ়া",
  Cumilla: "Kandirpar=কান্দিরপাড়",
  Bogura: "Satmatha=সাতমাথা",
};

/** Other ways to write a district, on top of the aliases in DISTRICTS. */
export const DISTRICT_SPELLINGS: Readonly<Record<string, string>> = {
  Brahmanbaria: "B Baria,Bbaria,বি বাড়িয়া,বিবাড়িয়া",
  "Chapai Nawabganj": "Chapai,চাঁপাই",
  Chattogram: "Ctg,চিটাগাং,চিটাগং,চট্রগ্রাম",
  "Cox's Bazar": "Coxbazar,Coxsbazar",
  Dhaka: "Dhk",
  Lakshmipur: "Lokkhipur,Lakkhipur,Laxmipur,লক্ষীপুর,লক্ষিপুর",
  Mymensingh: "Moymonsingh,Maymensingh",
  Narayanganj: "N Ganj,Nganj",
};
