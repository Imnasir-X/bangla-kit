// The words that order messages are read with. Lists, so that a word can be added without touching
// the reader. Words are separated by spaces, in both scripts.

const list = (s: string): ReadonlySet<string> => new Set(s.normalize("NFC").split(/\s+/));

/** Words of an address. A piece with one of these is an address, unless it names a product. */
export const ADDRESS_WORDS = list(
  "house hous home holding hold basa basha bari flat apartment apt floor tola level lift road rd sorok sarak lane goli gali " +
    "sector sec block section ward union para mohalla moholla mahalla village vill gram post thana upazila upozila upazilla " +
    "zila zilla jela jila district dist area elaka residential housing society estate tower building bhaban bhobon villa manzil " +
    "avenue ave sarani shoroni plaza colony quarter complex bazar bazaar sadar shodor dohs hall hostel room " +
    "বাসা বাড়ি বাড়ী হাউস হাউজ হোল্ডিং ফ্ল্যাট তলা লেভেল রোড সড়ক রাস্তা লেন গলি সেক্টর ব্লক সেকশন ওয়ার্ড ইউনিয়ন পাড়া মহল্লা গ্রাম " +
    "পোস্ট পোষ্ট ডাকঘর থানা উপজেলা জেলা এলাকা আবাসিক হাউজিং সোসাইটি এস্টেট টাওয়ার ভবন ভিলা মঞ্জিল এভিনিউ সরণি প্লাজা কলোনি কোয়ার্টার কমপ্লেক্স বাজার সদর হল হোস্টেল রুম",
);

/** Found in addresses, and also in names of goods: school bag, office shirt. */
export const PLACE_WORDS = list(
  "college school madrasa university hospital market office stand station mor more masjid mosjid mosque near pashe samne " +
    "opposite beside pase kache kachhe garments factory traders store shop enterprise ghat hat gate bank kotwali kotowali " +
    "কলেজ স্কুল মাদ্রাসা বিশ্ববিদ্যালয় হাসপাতাল মার্কেট অফিস স্ট্যান্ড স্টেশন মোড় মসজিদ পাশে সামনে কাছে গার্মেন্টস ট্রেডার্স স্টোর দোকান এন্টারপ্রাইজ বিপরীতে ঘাট হাট গেট ব্যাংক কোতোয়ালি কোতোয়ালী কোতয়ালী",
);

export const PRODUCT_WORDS = list(
  "shirt tshirt tshart polo panjabi punjabi payjama pajama kurti kurta kameez salwar selwar saree shari sari lehenga borka burqa abaya hijab " +
    "orna scarf gown frock dress blouse petticoat skirt jeans pant pants trouser joggers jacket hoodie sweater blazer coat koti vest genji ganji lungi gamcha " +
    "cap tupi topi hat belt tie socks moja mojar shoe shoes juta jutar sneaker sneakers sandal loafer boot slipper bag backpack purse wallet watch ghori ring " +
    "earring necklace bracelet churi payel sunglass sunglasses chosma jersey blanket kombol bedsheet chadar curtain porda pillow towel carpet mat " +
    "phone cover case charger cable headphone headphones earphone earbuds earbud speaker powerbank mouse keyboard router laptop tripod " +
    "fan light lamp bulb blender mixer grinder cooker kettle iron oven stove pan mug bottle glass plate bowl tiffin knife trimmer shaver dryer " +
    "cream lotion serum shampoo soap facewash perfume attar lipstick kajal makeup foundation powder oil honey modhu ghee dates khejur gur tea coffee " +
    "fish mach shutki rice chal dal chini sugar masala moshla pickle achar honey jama anklet nupur racket ball bat football helmet lock calculator calendar printer ink sticker card gift photo photoframe umbrella muffler shawl shal chair table sofa rack bed mattress cycle bicycle net holder power toy doll puzzle book books notebook pen diary frame clock plant seeds piece three combo set box pack kit katha " +
    "শার্ট টিশার্ট টি-শার্ট পোলো পাঞ্জাবি পাঞ্জাবী পায়জামা কুর্তি কুর্তা কামিজ সালোয়ার সেলোয়ার শাড়ি শাড়ী লেহেঙ্গা বোরকা বোরখা আবায়া হিজাব " +
    "ওড়না গাউন ফ্রক ড্রেস ব্লাউজ স্কার্ট জিন্স প্যান্ট ট্রাউজার জ্যাকেট হুডি সোয়েটার ব্লেজার কোট কটি গেঞ্জি লুঙ্গি গামছা ক্যাপ টুপি বেল্ট মোজা জুতা " +
    "স্যান্ডেল ব্যাগ পার্স ওয়ালেট মানিব্যাগ ঘড়ি আংটি কানের দুল চুড়ি নেকলেস সানগ্লাস চশমা জার্সি কম্বল চাদর পর্দা বালিশ তোয়ালে " +
    "মোবাইলের কভার চার্জার ক্যাবল হেডফোন ইয়ারফোন ইয়ারবাড স্পিকার ফ্যান লাইট বাল্ব ব্লেন্ডার মিক্সার কুকার কেটলি আয়রন প্যান মগ বোতল গ্লাস প্লেট " +
    "বাটি ট্রিমার ক্রিম লোশন সিরাম শ্যাম্পু সাবান পারফিউম আতর লিপস্টিক কাজল তেল মধু ঘি খেজুর গুড় চা কফি মাছ শুঁটকি চাল ডাল চিনি মসলা আচার আম লিচু জামা শাল মাফলার ক্যালেন্ডার ক্যালকুলেটর হেলমেট র‍্যাকেট বল ব্যাট ফুটবল চেয়ার টেবিল কার্ড গিফট ফটোফ্রেম সাইকেল পাওয়ার খেলনা পুতুল বই খাতা কলম ফ্রেম গাছ " +
    "থ্রি-পিস থ্রিপিস পিস সেট বক্স প্যাক প্যাকেট কাপড় ছাতা টর্চ",
);

export const COLOR_WORDS = list(
  "black white red blue green yellow pink purple orange brown grey gray maroon navy golden gold silver olive cream mint " +
    "kalo sada lal nil neel sobuj holud golapi beguni komola khoyeri badami " +
    "কালো সাদা লাল নীল সবুজ হলুদ গোলাপি গোলাপী বেগুনি কমলা খয়েরি বাদামি ধূসর মেরুন নেভি সোনালি রুপালি ব্ল্যাক হোয়াইট রেড ব্লু গ্রিন পিংক",
);

/** Said around an order, and not part of the goods, the name or the address. */
export const CHATTER = list(
  "vai bhai dada didi vaiya bhaiya vaia bhaia apu apa sir madam bro sis dear hi hello hey salam assalamu assalamualaikum alaikum walaikum " +
    "ami amar amr amake here want likhchi likhsi hoy pathaile receive alada amader ei oi eta ota eita oita sei je ta ti tar to na ji jee yes ok okay hae ha hea ar r and also then so tahole thakle hole " +
    "nibo nib nebo nite nilam nitam niben nichi nicchi lagbe lagto chai chacchi chacci diben den dien diyen dio din dite dilei diye pathan pathaben pathaiya " +
    "pathaiyen pathaien patan send need want take give get buy order orders ordered confirm korben koren korte korbo korlam korun kinbo kinte please plz pls kindly " +
    "akhon ekhon aj ajke kal kalke joldi taratari druto urgent asap ache ase available stock original product item i ill i'll will would like the this that one my me for of " +
    "deliver delivery to in at is a an from with cash on cod theke thaki bolchi bolsi number mobile phone call name address thikana deben rakhen rakhben jonno moddhe " +
    "ki kothay kobe koto dam price thanks thank you dhonnobad e te er here it its soho including whatsapp imo kisu dilam disi likhen bolen ashbe asbe pabo parcel jabe asi but abar same page apnar apnader taka tk bkash bikash nagad rocket advance paid due baki out nai nei cholbe holo ship walaikumassalam korle ager same please confirmed bolun check pai pay by dibo dib debo dile rekhe tai tei rong jodi jay pathano kinlam bon dorkar bolechilam note how much total can u it's its rest sent via trx id hoise hoyeche sathe aro add koren bolen rate valo bhalo " +
    "ভাই দাদা দিদি ভাইয়া আপু আপা স্যার ম্যাডাম সালাম আসসালামু আলাইকুম আসসালামুআলাইকুম হ্যালো হাই আমি আমার আমাকে আমাদের এই ঐ ওই এটা ওটা এইটা ওইটা সেই যে টা টি তো না জি জ্বি হ্যাঁ আর এবং " +
    "ও তাহলে থাকলে হলে নিব নিবো নেব নেবো নিতে নিলাম নিচ্ছি লাগবে চাই চাচ্ছি দিবেন দেবেন দেন দিন দিয়েন দিয়ে দিতে পাঠান পাঠাবেন পাঠায় পাঠিয়ে অর্ডার কনফার্ম করবেন করেন করুন করতে করব " +
    "করবো করলাম কিনতে কিনব প্লিজ দয়া করে এখন আজ আজকে কাল কালকে কালকের মধ্যে তাড়াতাড়ি দ্রুত আছে স্টক প্রোডাক্ট পণ্য জন্য থেকে থাকি বলছি লিখছি বলতেছি আলাদা মিলে হয় নাম্বার নম্বর মোবাইল ফোন কল নাম ঠিকানা " +
    "ডেলিভারি ক্যাশ অন কি কী কোথায় কবে কত দাম ধন্যবাদ একটু রাখবেন রাখেন সহ নাম্বারে নম্বরে নাম্বারটা দিলাম দিছি আপনার পাবো টাকা বিকাশ বিকাশে নগদ নগদে রকেট অগ্রিম বাকি নাই নেই চলবে হলো আসসালাম ওয়ালাইকুম ওয়ালাইকুমুস আচ্ছা নেন আগের চেক পাই এখনো দিব দিবো দেব দেবো দিলে যদি যায় পাঠানো রং রঙের বোন দরকার বলছিলেন সাথে আরো ভাল ভালো",
);

/** Given names that are common in Bangladesh, on top of the words name matching knows. */
export const GIVEN_NAMES = (
  "rahim karim rafiq rafiqul shafiq shafiqul rakib rakibul sakib shakib shakil sohel sohag sumon sujon rubel russel rasel jewel juel milon mamun masud " +
  "mizan mizanur habib habibur hafiz hafizur aziz azizul nazmul najmul nasir nazim jahid zahid zahidul jahangir alamgir kamal kamrul jamal jalal belal helal dulal " +
  "tanvir tanveer tareq tariq tarek arif ariful asif ashraf ashraful anis anisur ashik sadman sadik sabbir shihab siam sifat shuvo shuvro rony ronny roni " +
  "raju rajib rajiv rasheduzzaman rashed rashid ruhul robin robiul saiful saidul sayed shahid shahidul shamim shahin shahriar shahadat selim salim " +
  "imran imtiaz iqbal ismail ibrahim emon imon hridoy hasib mehedi mahmud mahmudul mahbub monir moniruzzaman mostofa mustafa mofiz mokles motin mosharraf " +
  "faisal fahim farhan faruk foysal firoz liton litu lokman nayeem naim nahid niloy noman nurul omar osman parvez pavel polash rifat riad riyad ripon " +
  "sagor sajid samir sanjid sazzad sourav tahmid touhid tuhin tushar yasin yusuf zubair bijoy biplob dipu gopal joy kumar partha pranto prodip shil saha dey debnath mondal biswas " +
  "ayesha asma afroza afrin afsana amena anika tahsin anwara bilkis dilruba farhana fahmida farida farzana fatema ferdous ferdousi habiba halima hasina ishrat israt jahan jannat jannatul " +
  "jesmin jui kohinur kulsum laila lamia lima lipi lucky maksuda maliha marium mariam mim mitu mitu moni monira munni nabila nadia nargis nasima nasrin nazma nila nipa nishat nusrat parvin " +
  "popy priya rabeya rahima rasheda razia rehana rifa rima rina ripa riya rokeya roksana ruma rumana runa rupa sabina sabiha sabrina sadia sakina salma samira sanjida sathi shathi " +
  "shabnam shahida shahnaz shanta sharmin shila shilpi shirin shiuli shumi sumi sonia suraiya sumaiya sumona sweety tahmina tamanna tania tanjila tasnim taslima yasmin zannat zarin " +
  "miah sheikh khan talukder howlader mollah molla sikder shikder munshi gazi fakir pramanik prodhan majumder matubbar patwary bepari mridha tabassum kabir kobir nahian rezwan rezwana jubayer junaid galib labib rafi rafsan rayhan raihan sohan sakhawat zaman mollik mallik akash badhon opu tonmoy tisha trisha nusaiba raisa maisha mehjabin mahfuz mahfuza moushumi mousumi jharna josna khaleda rokhsana selina shefali rani putul bristy brishti rana mia al amin hossain ahmed"
).split(/\s+/);

/** Places whose names are also ordinary words or names of people. They need support. */
export const WEAK_PLACES = list(
  "lama ruma kalai tala madan palash bandar boda bera juri paba itna dasar manda bagha kalia hatia rampal nakla sulla tarash bhanga anwara " +
    "kotwali gec epz oxygen goran kazla gacha technical shyampur sadar hasan jamal khan kamalnagar banani boyra " +
    "akbar shah ali paran makhdum raipur lalmohan jalalabad shibganj mirzapur nasirabad muradpur",
);
