// The upazilas of Bangladesh, by district, as reported up to July 2026. Written as "English=Bangla".
//
// Based on the list in @bangladeshi/bangladesh-address, compared with three other open lists, then
// corrected: new official spellings, names changed by gazette (Zianagar, Shantiganj) and the eight
// upazilas gazetted in 2026. City thanas are not upazilas and are not here.
//
// The base list is used under its licence:
//
// MIT License
//
// Copyright (c) 2021 Raju Ahmed
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

export const UPAZILA_ROWS: Readonly<Record<string, string>> = {
  Bagerhat:
    "Bagerhat Sadar=বাগেরহাট সদর,Chitalmari=চিতলমারী,Fakirhat=ফকিরহাট,Kachua=কচুয়া,Mollahat=মোল্লাহাট,Mongla=মোংলা,Morrelganj=মোরেলগঞ্জ,Rampal=রামপাল,Sarankhola=শরণখোলা",
  Bandarban:
    "Alikadam=আলীকদম,Bandarban Sadar=বান্দরবান সদর,Lama=লামা,Naikhongchhari=নাইক্ষ্যংছড়ি,Rowangchhari=রোয়াংছড়ি,Ruma=রুমা,Thanchi=থানচি",
  Barguna:
    "Amtali=আমতলী,Bamna=বামনা,Barguna Sadar=বরগুনা সদর,Betagi=বেতাগী,Patharghata=পাথরঘাটা,Taltali=তালতলী",
  Barishal:
    "Agailjhara=আগৈলঝাড়া,Babuganj=বাবুগঞ্জ,Bakerganj=বাকেরগঞ্জ,Banaripara=বানারীপাড়া,Barishal Sadar=বরিশাল সদর,Gaurnadi=গৌরনদী,Hizla=হিজলা,Mehendiganj=মেহেন্দিগঞ্জ,Muladi=মুলাদী,Wazirpur=উজিরপুর",
  Bhola:
    "Bhola Sadar=ভোলা সদর,Burhanuddin=বোরহানউদ্দিন,Char Fasson=চরফ্যাশন,Daulatkhan=দৌলতখান,Lalmohan=লালমোহন,Manpura=মনপুরা,Tazumuddin=তজুমদ্দিন",
  Bogura:
    "Adamdighi=আদমদীঘি,Bogura Sadar=বগুড়া সদর,Dhunat=ধুনট,Dhupchanchia=দুপচাঁচিয়া,Gabtali=গাবতলী,Kahaloo=কাহালু,Mokamtola=মোকামতলা,Nandigram=নন্দীগ্রাম,Sariakandi=সারিয়াকান্দি,Shajahanpur=শাজাহানপুর,Sherpur=শেরপুর,Shibganj=শিবগঞ্জ,Sonatala=সোনাতলা",
  Brahmanbaria:
    "Akhaura=আখাউড়া,Ashuganj=আশুগঞ্জ,Bancharampur=বাঞ্ছারামপুর,Bijoynagar=বিজয়নগর,Brahmanbaria Sadar=ব্রাহ্মণবাড়িয়া সদর,Kasba=কসবা,Nabinagar=নবীনগর,Nasirnagar=নাসিরনগর,Sarail=সরাইল",
  Chandpur:
    "Chandpur Sadar=চাঁদপুর সদর,Faridganj=ফরিদগঞ্জ,Haimchar=হাইমচর,Haziganj=হাজীগঞ্জ,Kachua=কচুয়া,Matlab Dakkhin=মতলব দক্ষিণ,Matlab Uttar=মতলব উত্তর,Shahrasti=শাহরাস্তি",
  "Chapai Nawabganj":
    "Bholahat=ভোলাহাট,Chapai Nawabganj Sadar=চাঁপাইনবাবগঞ্জ সদর,Gomastapur=গোমস্তাপুর,Nachole=নাচোল,Shibganj=শিবগঞ্জ",
  Chattogram:
    "Anwara=আনোয়ারা,Banshkhali=বাঁশখালী,Boalkhali=বোয়ালখালী,Chandanaish=চন্দনাইশ,Fatikchhari=ফটিকছড়ি,Fatikchhari Uttar=ফটিকছড়ি উত্তর,Hathazari=হাটহাজারী,Karnaphuli=কর্ণফুলী,Lohagara=লোহাগাড়া,Mirsharai=মীরসরাই,Patiya=পটিয়া,Rangunia=রাঙ্গুনিয়া,Raozan=রাউজান,Sandwip=সন্দ্বীপ,Satkania=সাতকানিয়া,Sitakunda=সীতাকুন্ড",
  Chuadanga:
    "Alamdanga=আলমডাঙ্গা,Chuadanga Sadar=চুয়াডাঙ্গা সদর,Damurhuda=দামুড়হুদা,Jibannagar=জীবননগর",
  "Cox's Bazar":
    "Chakaria=চকরিয়া,Cox's Bazar Sadar=কক্সবাজার সদর,Eidgaon=ঈদগাঁও,Kutubdia=কুতুবদিয়া,Maheshkhali=মহেশখালী,Matamuhuri=মাতামুহুরী,Pekua=পেকুয়া,Ramu=রামু,Teknaf=টেকনাফ,Ukhia=উখিয়া",
  Cumilla:
    "Bangra=বাঙ্গরা,Barura=বরুড়া,Brahmanpara=ব্রাহ্মণপাড়া,Burichong=বুড়িচং,Chandina=চান্দিনা,Chauddagram=চৌদ্দগ্রাম,Cumilla Adarsha Sadar=কুমিল্লা আদর্শ সদর,Cumilla Sadar Dakshin=কুমিল্লা সদর দক্ষিণ,Daudkandi=দাউদকান্দি,Debidwar=দেবিদ্বার,Homna=হোমনা,Laksam=লাকসাম,Lalmai=লালমাই,Meghna=মেঘনা,Monohargonj=মনোহরগঞ্জ,Muradnagar=মুরাদনগর,Nangalkot=নাঙ্গলকোট,Titas=তিতাস",
  Dhaka: "Dhamrai=ধামরাই,Dohar=দোহার,Keraniganj=কেরাণীগঞ্জ,Nawabganj=নবাবগঞ্জ,Savar=সাভার",
  Dinajpur:
    "Biral=বিরল,Birampur=বিরামপুর,Birganj=বীরগঞ্জ,Bochaganj=বোচাগঞ্জ,Chirirbandar=চিরিরবন্দর,Dinajpur Sadar=দিনাজপুর সদর,Ghoraghat=ঘোড়াঘাট,Hakimpur=হাকিমপুর,Kaharole=কাহারোল,Khansama=খানসামা,Nawabganj=নবাবগঞ্জ,Parbatipur=পার্বতীপুর,Phulbari=ফুলবাড়ী",
  Faridpur:
    "Alfadanga=আলফাডাঙ্গা,Bhanga=ভাঙ্গা,Boalmari=বোয়ালমারী,Charbhadrasan=চরভদ্রাসন,Faridpur Sadar=ফরিদপুর সদর,Madhukhali=মধুখালী,Nagarkanda=নগরকান্দা,Sadarpur=সদরপুর,Saltha=সালথা",
  Feni: "Chagalnaiya=ছাগলনাইয়া,Daganbhuiyan=দাগনভূঞা,Feni Sadar=ফেনী সদর,Fulgazi=ফুলগাজী,Parshuram=পরশুরাম,Sonagazi=সোনাগাজী",
  Gaibandha:
    "Fulchhari=ফুলছড়ি,Gaibandha Sadar=গাইবান্ধা সদর,Gobindaganj=গোবিন্দগঞ্জ,Palashbari=পলাশবাড়ী,Sadullapur=সাদুল্লাপুর,Saghata=সাঘাটা,Sundarganj=সুন্দরগঞ্জ",
  Gazipur:
    "Gazipur Sadar=গাজীপুর সদর,Kaliakior=কালিয়াকৈর,Kaliganj=কালীগঞ্জ,Kapasia=কাপাসিয়া,Sripur=শ্রীপুর",
  Gopalganj:
    "Gopalganj Sadar=গোপালগঞ্জ সদর,Kashiani=কাশিয়ানী,Kotalipara=কোটালীপাড়া,Muksudpur=মুকসুদপুর,Tungipara=টুঙ্গিপাড়া",
  Habiganj:
    "Ajmiriganj=আজমিরীগঞ্জ,Bahubal=বাহুবল,Baniachang=বানিয়াচং,Chunarughat=চুনারুঘাট,Habiganj Sadar=হবিগঞ্জ সদর,Lakhai=লাখাই,Madhabpur=মাধবপুর,Nabiganj=নবীগঞ্জ,Shaistagonj=শায়েস্তাগঞ্জ",
  Jamalpur:
    "Baksiganj=বকশীগঞ্জ,Dewanganj=দেওয়ানগঞ্জ,Islampur=ইসলামপুর,Jamalpur Sadar=জামালপুর সদর,Madarganj=মাদারগঞ্জ,Melandaha=মেলান্দহ,Sarishabari=সরিষাবাড়ী",
  Jashore:
    "Abhaynagar=অভয়নগর,Bagherpara=বাঘারপাড়া,Chaugachha=চৌগাছা,Jashore Sadar=যশোর সদর,Jhikargachha=ঝিকরগাছা,Keshabpur=কেশবপুর,Manirampur=মণিরামপুর,Sharsha=শার্শা",
  Jhalokati: "Jhalokati Sadar=ঝালকাঠি সদর,Kathalia=কাঁঠালিয়া,Nalchity=নলছিটি,Rajapur=রাজাপুর",
  Jhenaidah:
    "Harinakunda=হরিণাকুন্ডু,Jhenaidah Sadar=ঝিনাইদহ সদর,Kaliganj=কালীগঞ্জ,Kotchandpur=কোটচাঁদপুর,Maheshpur=মহেশপুর,Shailkupa=শৈলকুপা",
  Joypurhat:
    "Akkelpur=আক্কেলপুর,Joypurhat Sadar=জয়পুরহাট সদর,Kalai=কালাই,Khetlal=ক্ষেতলাল,Panchbibi=পাঁচবিবি",
  Khagrachhari:
    "Dighinala=দীঘিনালা,Guimara=গুইমারা,Khagrachhari Sadar=খাগড়াছড়ি সদর,Lakshmichhari=লক্ষ্মীছড়ি,Mahalchhari=মহালছড়ি,Manikchhari=মানিকছড়ি,Matiranga=মাটিরাঙ্গা,Panchhari=পানছড়ি,Ramgarh=রামগড়",
  Khulna:
    "Batiaghata=বটিয়াঘাটা,Dacope=দাকোপ,Dighalia=দিঘলিয়া,Dumuria=ডুমুরিয়া,Koyra=কয়রা,Paikgachha=পাইকগাছা,Phultala=ফুলতলা,Rupsa=রূপসা,Terokhada=তেরখাদা",
  Kishoreganj:
    "Astagram=অষ্টগ্রাম,Bajitpur=বাজিতপুর,Bhairab=ভৈরব,Hossainpur=হোসেনপুর,Itna=ইটনা,Karimganj=করিমগঞ্জ,Katiadi=কটিয়াদী,Kishoreganj Sadar=কিশোরগঞ্জ সদর,Kuliarchar=কুলিয়ারচর,Mithamain=মিঠামইন,Nikli=নিকলী,Pakundia=পাকুন্দিয়া,Tarail=তাড়াইল",
  Kurigram:
    "Bhurungamari=ভূরুঙ্গামারী,Char Rajibpur=চর রাজিবপুর,Chilmari=চিলমারী,Kurigram Sadar=কুড়িগ্রাম সদর,Nageshwari=নাগেশ্বরী,Phulbari=ফুলবাড়ী,Rajarhat=রাজারহাট,Rowmari=রৌমারী,Ulipur=উলিপুর",
  Kushtia:
    "Bheramara=ভেড়ামারা,Daulatpur=দৌলতপুর,Khoksa=খোকসা,Kumarkhali=কুমারখালী,Kushtia Sadar=কুষ্টিয়া সদর,Mirpur=মিরপুর",
  Lakshmipur:
    "Chandraganj=চন্দ্রগঞ্জ,Kamalnagar=কমলনগর,Lakshmipur Sadar=লক্ষ্মীপুর সদর,Raipur=রায়পুর,Ramganj=রামগঞ্জ,Ramgati=রামগতি",
  Lalmonirhat:
    "Aditmari=আদিতমারী,Hatibandha=হাতীবান্ধা,Kaliganj=কালীগঞ্জ,Lalmonirhat Sadar=লালমনিরহাট সদর,Patgram=পাটগ্রাম",
  Madaripur:
    "Dasar=ডাসার,Kalkini=কালকিনি,Madaripur Sadar=মাদারীপুর সদর,Rajoir=রাজৈর,Shibchar=শিবচর",
  Magura: "Magura Sadar=মাগুরা সদর,Mohammadpur=মহম্মদপুর,Shalikha=শালিখা,Sreepur=শ্রীপুর",
  Manikganj:
    "Daulatpur=দৌলতপুর,Ghior=ঘিওর,Harirampur=হরিরামপুর,Manikganj Sadar=মানিকগঞ্জ সদর,Saturia=সাটুরিয়া,Shibalaya=শিবালয়,Singair=সিংগাইর",
  Meherpur: "Gangni=গাংনী,Meherpur Sadar=মেহেরপুর সদর,Mujibnagar=মুজিবনগর",
  Moulvibazar:
    "Barlekha=বড়লেখা,Juri=জুড়ী,Kamalganj=কমলগঞ্জ,Kulaura=কুলাউড়া,Moulvibazar Sadar=মৌলভীবাজার সদর,Rajnagar=রাজনগর,Sreemangal=শ্রীমঙ্গল",
  Munshiganj:
    "Gazaria=গজারিয়া,Lohajang=লৌহজং,Munshiganj Sadar=মুন্সীগঞ্জ সদর,Sirajdikhan=সিরাজদিখান,Sreenagar=শ্রীনগর,Tongibari=টংগিবাড়ী",
  Mymensingh:
    "Bhaluka=ভালুকা,Dakshin Gafargaon=দক্ষিণ গফরগাঁও,Dhobaura=ধোবাউড়া,Fulbaria=ফুলবাড়ীয়া,Gaffargaon=গফরগাঁও,Gauripur=গৌরীপুর,Haluaghat=হালুয়াঘাট,Ishwarganj=ঈশ্বরগঞ্জ,Muktagachha=মুক্তাগাছা,Mymensingh Sadar=ময়মনসিংহ সদর,Nandail=নান্দাইল,Phulpur=ফুলপুর,Tarakanda=তারাকান্দা,Trishal=ত্রিশাল",
  Naogaon:
    "Atrai=আত্রাই,Badalgachhi=বদলগাছী,Dhamoirhat=ধামইরহাট,Manda=মান্দা,Mohadevpur=মহাদেবপুর,Naogaon Sadar=নওগাঁ সদর,Niamatpur=নিয়ামতপুর,Patnitala=পত্নীতলা,Porsha=পোরশা,Raninagar=রাণীনগর,Sapahar=সাপাহার",
  Narail: "Kalia=কালিয়া,Lohagara=লোহাগড়া,Narail Sadar=নড়াইল সদর",
  Narayanganj:
    "Araihazar=আড়াইহাজার,Bandar=বন্দর,Narayanganj Sadar=নারায়ণগঞ্জ সদর,Rupganj=রূপগঞ্জ,Sonargaon=সোনারগাঁ",
  Narsingdi:
    "Belabo=বেলাবো,Monohardi=মনোহরদী,Narsingdi Sadar=নরসিংদী সদর,Palash=পলাশ,Raipura=রায়পুরা,Shibpur=শিবপুর",
  Natore:
    "Bagatipara=বাগাতিপাড়া,Baraigram=বড়াইগ্রাম,Gurudaspur=গুরুদাসপুর,Lalpur=লালপুর,Naldanga=নলডাঙ্গা,Natore Sadar=নাটোর সদর,Singra=সিংড়া",
  Netrokona:
    "Atpara=আটপাড়া,Barhatta=বারহাট্টা,Durgapur=দুর্গাপুর,Kalmakanda=কলমাকান্দা,Kendua=কেন্দুয়া,Khaliajuri=খালিয়াজুরী,Madan=মদন,Mohanganj=মোহনগঞ্জ,Netrokona Sadar=নেত্রকোণা সদর,Purbadhala=পূর্বধলা",
  Nilphamari:
    "Dimla=ডিমলা,Domar=ডোমার,Jaldhaka=জলঢাকা,Kishoreganj=কিশোরগঞ্জ,Nilphamari Sadar=নীলফামারী সদর,Saidpur=সৈয়দপুর",
  Noakhali:
    "Begumganj=বেগমগঞ্জ,Chatkhil=চাটখিল,Companyganj=কোম্পানীগঞ্জ,Hatia=হাতিয়া,Kobirhat=কবিরহাট,Noakhali Sadar=নোয়াখালী সদর,Shenbag=সেনবাগ,Sonaimuri=সোনাইমুড়ী,Subarnachar=সুবর্ণচর",
  Pabna:
    "Atgharia=আটঘরিয়া,Bera=বেড়া,Bhangura=ভাঙ্গুড়া,Chatmohar=চাটমোহর,Faridpur=ফরিদপুর,Ishwardi=ঈশ্বরদী,Pabna Sadar=পাবনা সদর,Santhia=সাঁথিয়া,Sujanagar=সুজানগর",
  Panchagarh:
    "Atwari=আটোয়ারী,Boda=বোদা,Debiganj=দেবীগঞ্জ,Panchagarh Sadar=পঞ্চগড় সদর,Tetulia=তেঁতুলিয়া",
  Patuakhali:
    "Bauphal=বাউফল,Dashmina=দশমিনা,Dumki=দুমকি,Galachipa=গলাচিপা,Kalapara=কলাপাড়া,Mirzaganj=মির্জাগঞ্জ,Patuakhali Sadar=পটুয়াখালী সদর,Rangabali=রাঙ্গাবালী",
  Pirojpur:
    "Bhandaria=ভান্ডারিয়া,Kaukhali=কাউখালী,Mathbaria=মঠবাড়িয়া,Nazirpur=নাজিরপুর,Nesarabad=নেছারাবাদ,Pirojpur Sadar=পিরোজপুর সদর,Zianagar=জিয়ানগর",
  Rajbari:
    "Baliakandi=বালিয়াকান্দি,Goalanda=গোয়ালন্দ,Kalukhali=কালুখালী,Pangsha=পাংশা,Rajbari Sadar=রাজবাড়ী সদর",
  Rajshahi:
    "Bagha=বাঘা,Bagmara=বাগমারা,Charghat=চারঘাট,Durgapur=দুর্গাপুর,Godagari=গোদাগাড়ী,Mohanpur=মোহনপুর,Paba=পবা,Puthia=পুঠিয়া,Tanore=তানোর",
  Rangamati:
    "Baghaichhari=বাঘাইছড়ি,Barkal=বরকল,Belaichhari=বিলাইছড়ি,Juraichhari=জুরাছড়ি,Kaptai=কাপ্তাই,Kaukhali=কাউখালী,Langadu=লংগদু,Naniarchar=নানিয়ারচর,Rajasthali=রাজস্থলী,Rangamati Sadar=রাঙ্গামাটি সদর",
  Rangpur:
    "Badarganj=বদরগঞ্জ,Gangachara=গংগাচড়া,Kaunia=কাউনিয়া,Mithapukur=মিঠাপুকুর,Pirgachha=পীরগাছা,Pirganj=পীরগঞ্জ,Rangpur Sadar=রংপুর সদর,Taraganj=তারাগঞ্জ",
  Satkhira:
    "Assasuni=আশাশুনি,Debhata=দেবহাটা,Kalaroa=কলারোয়া,Kaliganj=কালিগঞ্জ,Satkhira Sadar=সাতক্ষীরা সদর,Shyamnagar=শ্যামনগর,Tala=তালা",
  Shariatpur:
    "Bhedarganj=ভেদরগঞ্জ,Damudya=ডামুড্যা,Gosairhat=গোসাইরহাট,Jajira=জাজিরা,Naria=নড়িয়া,Shariatpur Sadar=শরীয়তপুর সদর",
  Sherpur:
    "Jhenaigati=ঝিনাইগাতী,Nakla=নকলা,Nalitabari=নালিতাবাড়ী,Sherpur Sadar=শেরপুর সদর,Sreebardi=শ্রীবরদী",
  Sirajganj:
    "Belkuchi=বেলকুচি,Chauhali=চৌহালী,Kamarkhanda=কামারখন্দ,Kazipur=কাজিপুর,Raiganj=রায়গঞ্জ,Shahjadpur=শাহজাদপুর,Sirajganj Sadar=সিরাজগঞ্জ সদর,Tarash=তাড়াশ,Ullahpara=উল্লাপাড়া",
  Sunamganj:
    "Bishwamvarpur=বিশ্বম্ভরপুর,Chhatak=ছাতক,Derai=দিরাই,Dharampasha=ধর্মপাশা,Dowarabazar=দোয়ারাবাজার,Jagannathpur=জগন্নাথপুর,Jamalganj=জামালগঞ্জ,Madhyanagar=মধ্যনগর,Shantiganj=শান্তিগঞ্জ,Sulla=শাল্লা,Sunamganj Sadar=সুনামগঞ্জ সদর,Tahirpur=তাহিরপুর",
  Sylhet:
    "Balaganj=বালাগঞ্জ,Beanibazar=বিয়ানীবাজার,Bishwanath=বিশ্বনাথ,Companiganj=কোম্পানীগঞ্জ,Dakshin Surma=দক্ষিণ সুরমা,Fenchuganj=ফেঞ্চুগঞ্জ,Golapganj=গোলাপগঞ্জ,Gowainghat=গোয়াইনঘাট,Jaintiapur=জৈন্তাপুর,Kanaighat=কানাইঘাট,Osmaninagar=ওসমানীনগর,Sylhet Sadar=সিলেট সদর,Zakiganj=জকিগঞ্জ",
  Tangail:
    "Basail=বাসাইল,Bhuapur=ভূঞাপুর,Delduar=দেলদুয়ার,Dhanbari=ধনবাড়ী,Ghatail=ঘাটাইল,Gopalpur=গোপালপুর,Kalihati=কালিহাতী,Madhupur=মধুপুর,Mirzapur=মির্জাপুর,Nagarpur=নাগরপুর,Sakhipur=সখিপুর,Tangail Sadar=টাঙ্গাইল সদর",
  Thakurgaon:
    "Baliadangi=বালিয়াডাঙ্গী,Bhulli=ভূল্লী,Haripur=হরিপুর,Pirganj=পীরগঞ্জ,Ranisankail=রাণীশংকৈল,Ruhia=রুহিয়া,Thakurgaon Sadar=ঠাকুরগাঁও সদর",
};

/** Older names and other spellings: district, name, then the others. */
export const UPAZILA_ALIASES: readonly (readonly [string, string, ...string[]])[] = [
  ["Barishal", "Barishal Sadar", "Barisal Sadar"],
  ["Bogura", "Bogura Sadar", "Bogra Sadar"],
  ["Bogura", "Shajahanpur", "Sahajanpur"],
  ["Chapai Nawabganj", "Chapai Nawabganj Sadar", "Nawabganj Sadar"],
  [
    "Cumilla",
    "Cumilla Adarsha Sadar",
    "Comilla Sadar",
    "Cumilla Sadar",
    "কুমিল্লা সদর",
    "আদর্শ সদর",
  ],
  ["Cumilla", "Cumilla Sadar Dakshin", "Comilla Sadar South", "Sadar Dakshin", "সদর দক্ষিণ"],
  ["Cumilla", "Monohargonj", "Monohorgonj"],
  ["Faridpur", "Saltha", "Shaltha"],
  ["Feni", "Daganbhuiyan", "Daganbhyan", "Dagonbhuiyan"],
  ["Feni", "Fulgazi", "Fhulgazi"],
  ["Jashore", "Jashore Sadar", "Jessore Sadar"],
  ["Lakshmipur", "Kamalnagar", "Komol Nagar"],
  ["Netrokona", "Netrokona Sadar", "Netrakona Sadar"],
  ["Noakhali", "Subarnachar", "Suborno Char"],
  ["Pirojpur", "Nesarabad", "Swarupkati", "স্বরূপকাঠি"],
  ["Pirojpur", "Zianagar", "Indurkani", "ইন্দুরকানী"],
  ["Rajbari", "Goalanda", "Goalandaghat"],
  ["Rangamati", "Baghaichhari", "Bagaichhari"],
  ["Rangamati", "Naniarchar", "Nannerchar"],
  ["Sunamganj", "Shantiganj", "South Sunamganj", "Dakshin Sunamganj", "দক্ষিণ সুনামগঞ্জ"],
];
