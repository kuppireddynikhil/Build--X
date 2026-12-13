-- =============================================================================
-- Build-X: 2024 CSM Student Batch Provisioning (329 Students)
-- =============================================================================
-- Safe & repeatable: run in Supabase SQL Editor AFTER schema migrations.
-- Creates or updates Supabase Auth accounts (auth.users + auth.identities) and
-- public.profiles for all 329 CSM 2024 students (3rd Year, Graduation 2028)
-- with initial password `BuildX2026`.
--
-- If an account already exists, its Auth password is updated to `BuildX2026`.
-- The final SELECT returns the credentials table in Supabase SQL Editor
-- so you can click "Export" (CSV) immediately.
-- =============================================================================

CREATE TEMP TABLE IF NOT EXISTS tmp_csm_credentials (
  full_name text NOT NULL,
  roll_number text NOT NULL,
  email text NOT NULL,
  username text NOT NULL,
  temp_password text,
  status text NOT NULL
);

TRUNCATE tmp_csm_credentials;

BEGIN;

SET LOCAL search_path TO public, extensions, auth;

INSERT INTO public.departments (code, name)
VALUES ('CSM', 'Computer Science and Engineering (AI & ML)')
ON CONFLICT (code) DO NOTHING;

DO $$
DECLARE
  v_row record;
  v_user_id uuid;
  v_existing_auth_id uuid;
  v_profile_exists boolean;
  v_username text;
  v_existing_username text;
  v_temp_password text := 'BuildX2026';
  v_pw_hash text := crypt('BuildX2026', gen_salt('bf'));
BEGIN
  FOR v_row IN
    SELECT * FROM (
      VALUES
        ('AEDUMBAKU JYOTHSNA', '24BFA33001', '2024csm.r01@svce.edu.in'),
        ('AILA SREENIVASA TEJA', '24BFA33002', '2024csm.r02@svce.edu.in'),
        ('ALAKUNTA SRAVYA', '24BFA33003', '2024csm.r03@svce.edu.in'),
        ('AMARAMBEDU DILEEP', '24BFA33004', '2024csm.r04@svce.edu.in'),
        ('AMMI REDDY SUBBA REDDY', '24BFA33005', '2024csm.r05@svce.edu.in'),
        ('AMMILINENI KEERTHI', '24BFA33006', '2024csm.r06@svce.edu.in'),
        ('AMMINENI SANTHOSH', '24BFA33007', '2024csm.r07@svce.edu.in'),
        ('AMULURU NAGARAJU', '24BFA33008', '2024csm.r08@svce.edu.in'),
        ('ANEM GNANA GANESH', '24BFA33009', '2024csm.r09@svce.edu.in'),
        ('ANGADI VARAPRASAD', '24BFA33010', '2024csm.r10@svce.edu.in'),
        ('ANIPIREDDY SUVANDITHA REDDY', '24BFA33011', '2024csm.r11@svce.edu.in'),
        ('ANKIREDDY CHETAN VAYUNANDAN REDDY', '24BFA33012', '2024csm.r12@svce.edu.in'),
        ('ANKU NITHYA SREE', '24BFA33013', '2024csm.r13@svce.edu.in'),
        ('ANNAM YOGITHA', '24BFA33014', '2024csm.r14@svce.edu.in'),
        ('ANNAMETI CHATHRAPATHI', '24BFA33015', '2024csm.r15@svce.edu.in'),
        ('ANNANGI MRUDULA', '24BFA33016', '2024csm.r16@svce.edu.in'),
        ('ANNAREDDY GANGA SIVA VARDHAN REDDY', '24BFA33017', '2024csm.r17@svce.edu.in'),
        ('ANTHATI KALYANI', '24BFA33018', '2024csm.r18@svce.edu.in'),
        ('ANTHATI POOJITHA', '24BFA33019', '2024csm.r19@svce.edu.in'),
        ('ANUGULA PADMA SREE', '24BFA33020', '2024csm.r20@svce.edu.in'),
        ('ANUMULA SHARANYA', '24BFA33021', '2024csm.r21@svce.edu.in'),
        ('ARIGELA JOSHNAVI', '24BFA33022', '2024csm.r22@svce.edu.in'),
        ('ARISETTY NIKHITHA', '24BFA33023', '2024csm.r23@svce.edu.in'),
        ('ARUMURI EKA PUJITHA', '24BFA33024', '2024csm.r24@svce.edu.in'),
        ('ARUNAGIRI VENKATESH', '24BFA33025', '2024csm.r25@svce.edu.in'),
        ('ATHIKAYALA VINAY', '24BFA33026', '2024csm.r26@svce.edu.in'),
        ('ATHURU MANJEETH', '24BFA33027', '2024csm.r27@svce.edu.in'),
        ('AVULA HARSHAVARDHAN REDDY', '24BFA33028', '2024csm.r28@svce.edu.in'),
        ('AVULA YUVAPRIYA', '24BFA33029', '2024csm.r29@svce.edu.in'),
        ('B KEERTHI', '24BFA33030', '2024csm.r30@svce.edu.in'),
        ('BADHUR GNANA DEEPIKA', '24BFA33031', '2024csm.r31@svce.edu.in'),
        ('BAJANTHRI HEMA VARSHINI', '24BFA33032', '2024csm.r32@svce.edu.in'),
        ('BALLAPURAM VARSHITHA SAI', '24BFA33033', '2024csm.r33@svce.edu.in'),
        ('BASETTI RAKSHITHA', '24BFA33034', '2024csm.r34@svce.edu.in'),
        ('BATHTHALA HARINI', '24BFA33035', '2024csm.r35@svce.edu.in'),
        ('BATTALA JASWANTHI', '24BFA33036', '2024csm.r36@svce.edu.in'),
        ('BATTEPATI VEDHAVYAS', '24BFA33037', '2024csm.r37@svce.edu.in'),
        ('BEEDA SRIHITHA', '24BFA33038', '2024csm.r38@svce.edu.in'),
        ('BHEEMISETTY SAI LAKSHMI', '24BFA33039', '2024csm.r39@svce.edu.in'),
        ('BHUMIREDDYKRISHNAMMAGARI SRAVANKUMAR REDDY', '24BFA33040', '2024csm.r40@svce.edu.in'),
        ('BILLU REKHA', '24BFA33041', '2024csm.r41@svce.edu.in'),
        ('BODAGALA CHENCHU SARIKA', '24BFA33042', '2024csm.r42@svce.edu.in'),
        ('BODDUBOINA SUBHASH', '24BFA33043', '2024csm.r43@svce.edu.in'),
        ('BOGGITI SHEEBA RANI', '24BFA33044', '2024csm.r44@svce.edu.in'),
        ('BOGGULA JYOSHNA', '24BFA33045', '2024csm.r45@svce.edu.in'),
        ('BOYA BHARATH TEJA', '24BFA33046', '2024csm.r46@svce.edu.in'),
        ('BOYANA HARSHITHA', '24BFA33047', '2024csm.r47@svce.edu.in'),
        ('BUCHINAIDUKANDRIGA UDAY KIRAN', '24BFA33048', '2024csm.r48@svce.edu.in'),
        ('BUDDAREDDY GNANALAHARI', '24BFA33049', '2024csm.r49@svce.edu.in'),
        ('BUDDI VENKATAPRASANNA', '24BFA33050', '2024csm.r50@svce.edu.in'),
        ('BUGGA NAVYA', '24BFA33051', '2024csm.r51@svce.edu.in'),
        ('BUGGA POOJITHA', '24BFA33052', '2024csm.r52@svce.edu.in'),
        ('BUKKE ARUN NAIK', '24BFA33053', '2024csm.r53@svce.edu.in'),
        ('CHALIMI YARRISWAMY', '24BFA33054', '2024csm.r54@svce.edu.in'),
        ('CHEEDELLA SAI LAKSHMI HANSHITHA', '24BFA33055', '2024csm.r55@svce.edu.in'),
        ('CHEEMALA PAVAN KUMAR', '24BFA33056', '2024csm.r56@svce.edu.in'),
        ('CHEERLA POOJA SREE', '24BFA33057', '2024csm.r57@svce.edu.in'),
        ('CHERUKURI VASTAV SEKAR', '24BFA33058', '2024csm.r58@svce.edu.in'),
        ('CHIDATHALA RUCHITHA', '24BFA33059', '2024csm.r59@svce.edu.in'),
        ('CHINNIREDDY KALPITHA', '24BFA33060', '2024csm.r60@svce.edu.in'),
        ('CHINTAMANI MANOJ RAM SAI', '24BFA33061', '2024csm.r61@svce.edu.in'),
        ('CHINTHA PRUDVIRAJ', '24BFA33062', '2024csm.r62@svce.edu.in'),
        ('CHINTHASETTY SARAYU SAMHITHA', '24BFA33063', '2024csm.r63@svce.edu.in'),
        ('D POOJITHA', '24BFA33064', '2024csm.r64@svce.edu.in'),
        ('DAKSHIRAJU HEMACHARAN', '24BFA33065', '2024csm.r65@svce.edu.in'),
        ('DANDE MAHESWARI', '24BFA33066', '2024csm.r66@svce.edu.in'),
        ('DANDU YUVA CHARITHA', '24BFA33067', '2024csm.r67@svce.edu.in'),
        ('DASARI SRINIVASAN DILEEP', '24BFA33068', '2024csm.r68@svce.edu.in'),
        ('DEEPTIMAHANTI KUSUMA KUMAR', '24BFA33069', '2024csm.r69@svce.edu.in'),
        ('DEVAKI VENKATA RAKSHITHA', '24BFA33070', '2024csm.r70@svce.edu.in'),
        ('KATTUBADI SHANAWAZ', '24BFA33071', '2024csm.r71@svce.edu.in'),
        ('AKKALAREDDY DINESH REDDY', '24BFA33072', '2024csm.r72@svce.edu.in'),
        ('BASIREDDY PRADEEP KUMAR REDDY', '24BFA33073', '2024csm.r73@svce.edu.in'),
        ('DASARI GANESH YADAV', '24BFA33074', '2024csm.r74@svce.edu.in'),
        ('DEVASATH KAVITHA', '24BFA33075', '2024csm.r75@svce.edu.in'),
        ('DEVULAPALLI SANTOSH REDDY', '24BFA33076', '2024csm.r76@svce.edu.in'),
        ('DHONIPARTHI BHARATH CHANDRA', '24BFA33077', '2024csm.r77@svce.edu.in'),
        ('DOGUPARTHI BHANU POOJITHA', '24BFA33078', '2024csm.r78@svce.edu.in'),
        ('DONTHU ROHITH KUMAR', '24BFA33079', '2024csm.r79@svce.edu.in'),
        ('DUNGAVATH BHUMIKA BAI', '24BFA33080', '2024csm.r80@svce.edu.in'),
        ('EDEM SURYA TEJASWINI', '24BFA33081', '2024csm.r81@svce.edu.in'),
        ('G BHAVYA', '24BFA33082', '2024csm.r82@svce.edu.in'),
        ('G S CHARAN', '24BFA33083', '2024csm.r83@svce.edu.in'),
        ('GAJJALA BHARATHI', '24BFA33084', '2024csm.r84@svce.edu.in'),
        ('GAJULA SAI LAKSHMI', '24BFA33085', '2024csm.r85@svce.edu.in'),
        ('GALLA VENKATA SWAROOPA', '24BFA33086', '2024csm.r86@svce.edu.in'),
        ('GANDALA RAKESH', '24BFA33087', '2024csm.r87@svce.edu.in'),
        ('GANDHAM PRIYANKA', '24BFA33088', '2024csm.r88@svce.edu.in'),
        ('GANDIKOTA UNNATHI SINGH', '24BFA33089', '2024csm.r89@svce.edu.in'),
        ('GANGISETTY SULOCHANA', '24BFA33090', '2024csm.r90@svce.edu.in'),
        ('GOALLA BHUVANESH', '24BFA33091', '2024csm.r91@svce.edu.in'),
        ('GOGULA CHARITHASREE', '24BFA33092', '2024csm.r92@svce.edu.in'),
        ('GONTUMUKKALA JYOTHIKA', '24BFA33093', '2024csm.r93@svce.edu.in'),
        ('GOSANGI NIKHILA SRI', '24BFA33094', '2024csm.r94@svce.edu.in'),
        ('GUDURU NAGA NEERAJ', '24BFA33095', '2024csm.r95@svce.edu.in'),
        ('GUMMADISANI SWAPNA', '24BFA33096', '2024csm.r96@svce.edu.in'),
        ('GUMMILLA USHA', '24BFA33097', '2024csm.r97@svce.edu.in'),
        ('GUNDABATHINA SASHANK', '24BFA33098', '2024csm.r98@svce.edu.in'),
        ('GUNTAKRINDAPALLI DEEKSHITHA', '24BFA33099', '2024csm.r99@svce.edu.in'),
        ('GURIJALA KESAVA CHOWDARY', '24BFA33100', '2024csm.r100@svce.edu.in'),
        ('GURRAM HARI PUJITHA', '24BFA33101', '2024csm.r101@svce.edu.in'),
        ('GURRAM TEJ DEEP', '24BFA33102', '2024csm.r102@svce.edu.in'),
        ('H DIMPLE', '24BFA33103', '2024csm.r103@svce.edu.in'),
        ('HASTI SUJANVARMA', '24BFA33104', '2024csm.r104@svce.edu.in'),
        ('I LIKHITH SAI', '24BFA33105', '2024csm.r105@svce.edu.in'),
        ('INTHA PRASANNA LAKSHMI', '24BFA33106', '2024csm.r106@svce.edu.in'),
        ('J YUVA TEJA', '24BFA33107', '2024csm.r107@svce.edu.in'),
        ('JALAPOTHU KARTHIEK REDDY', '24BFA33108', '2024csm.r108@svce.edu.in'),
        ('JAYARAMAN VIJAYAKUMAR RAKSHITHA', '24BFA33109', '2024csm.r109@svce.edu.in'),
        ('JEELA JARLA LIKHITHA', '24BFA33110', '2024csm.r110@svce.edu.in'),
        ('JOGA MANVITHA', '24BFA33111', '2024csm.r111@svce.edu.in'),
        ('JONNALAGADDA VISHNU SAI', '24BFA33112', '2024csm.r112@svce.edu.in'),
        ('JUTURU KARTHIK', '24BFA33113', '2024csm.r113@svce.edu.in'),
        ('K ARPITHA', '24BFA33114', '2024csm.r114@svce.edu.in'),
        ('K DEEPTHI SAI', '24BFA33115', '2024csm.r115@svce.edu.in'),
        ('K R ELUMALAI', '24BFA33116', '2024csm.r116@svce.edu.in'),
        ('K SAAROOPYA SREE', '24BFA33117', '2024csm.r117@svce.edu.in'),
        ('K VARSHITA', '24BFA33118', '2024csm.r118@svce.edu.in'),
        ('KALLURU LAKSHMI PRATHAP', '24BFA33119', '2024csm.r119@svce.edu.in'),
        ('KALLURU PRADEEP', '24BFA33120', '2024csm.r120@svce.edu.in'),
        ('KALLURU TEJASWAROOP REDDY', '24BFA33121', '2024csm.r121@svce.edu.in'),
        ('KAMASANI ROHITH', '24BFA33122', '2024csm.r122@svce.edu.in'),
        ('KAMIREDDY JYOSHNA', '24BFA33123', '2024csm.r123@svce.edu.in'),
        ('KANAKA MEGHANA SAI', '24BFA33124', '2024csm.r124@svce.edu.in'),
        ('KANIPAKAM ANIRUDH', '24BFA33125', '2024csm.r125@svce.edu.in'),
        ('KANUPARTHI HARSHITHA', '24BFA33126', '2024csm.r126@svce.edu.in'),
        ('KARANAM MONIKA', '24BFA33127', '2024csm.r127@svce.edu.in'),
        ('KARANAM SAI PRIYA', '24BFA33128', '2024csm.r128@svce.edu.in'),
        ('KASARAM CHIRU HASINI', '24BFA33129', '2024csm.r129@svce.edu.in'),
        ('KASARAM PARVATHI', '24BFA33130', '2024csm.r130@svce.edu.in'),
        ('KASETTI JAGAN MOHAN', '24BFA33131', '2024csm.r131@svce.edu.in'),
        ('KASIMKUPPAM HARI KIRAN', '24BFA33132', '2024csm.r132@svce.edu.in'),
        ('KATNAGALLU SUSMITHA', '24BFA33133', '2024csm.r133@svce.edu.in'),
        ('KAVADI HASINI', '24BFA33134', '2024csm.r134@svce.edu.in'),
        ('KETHA NAGA MALLESWARI', '24BFA33135', '2024csm.r135@svce.edu.in'),
        ('KHIMAVATH GUNASEKHAR NAIK', '24BFA33136', '2024csm.r136@svce.edu.in'),
        ('KISHORE SAI LAKSHMI', '24BFA33137', '2024csm.r137@svce.edu.in'),
        ('KOGILI AJAY KUMAR', '24BFA33138', '2024csm.r138@svce.edu.in'),
        ('KOKKANTI NIKITHA', '24BFA33139', '2024csm.r139@svce.edu.in'),
        ('KOLOLLA DURGA PRASAD', '24BFA33140', '2024csm.r140@svce.edu.in'),
        ('KONDURU VYSHNAVI', '24BFA33141', '2024csm.r141@svce.edu.in'),
        ('KOPPALA SUPRIYA', '24BFA33142', '2024csm.r142@svce.edu.in'),
        ('KUPPIREDDYGARI MOHITH REDDY', '24BFA33143', '2024csm.r143@svce.edu.in'),
        ('THAMBICHETTY VENKAT SATHWIK', '24BFA33144', '2024csm.r144@svce.edu.in'),
        ('KALANETI TRINADH', '24BFA33145', '2024csm.r145@svce.edu.in'),
        ('KOTHA RISHITHA', '24BFA33146', '2024csm.r146@svce.edu.in'),
        ('KOTHAPALLI NAVYASRI', '24BFA33147', '2024csm.r147@svce.edu.in'),
        ('KOTHURU VENKATA YOGENDRA KUMAR', '24BFA33148', '2024csm.r148@svce.edu.in'),
        ('KUDUMU GOWTHAMI', '24BFA33149', '2024csm.r149@svce.edu.in'),
        ('KUMMITHI LAKSHMI LEHANA REDDY', '24BFA33150', '2024csm.r150@svce.edu.in'),
        ('KUNCHALA GREG SYLVESTER', '24BFA33151', '2024csm.r151@svce.edu.in'),
        ('KUPPILI YESASWINI', '24BFA33152', '2024csm.r152@svce.edu.in'),
        ('KUPPIREDDY NIKHIL', '24BFA33153', '2024csm.r153@svce.edu.in'),
        ('KURUBA DHARSHAN', '24BFA33154', '2024csm.r154@svce.edu.in'),
        ('LEKKALA VENU GOPAL REDDY', '24BFA33155', '2024csm.r155@svce.edu.in'),
        ('LINGALA HASINI', '24BFA33156', '2024csm.r156@svce.edu.in'),
        ('MACHA VENKATALAKSHMI', '24BFA33157', '2024csm.r157@svce.edu.in'),
        ('MADDALI SRAVANTHI', '24BFA33158', '2024csm.r158@svce.edu.in'),
        ('MADITHATI PRANITHA', '24BFA33159', '2024csm.r159@svce.edu.in'),
        ('MAKANI PREKSHITHA', '24BFA33160', '2024csm.r160@svce.edu.in'),
        ('MAKIREDDY SOWMYA', '24BFA33161', '2024csm.r161@svce.edu.in'),
        ('MALAVATHU ADHYOA', '24BFA33162', '2024csm.r162@svce.edu.in'),
        ('MALLAVARAPU KAVYA', '24BFA33163', '2024csm.r163@svce.edu.in'),
        ('MALLIKA POOJITHA', '24BFA33164', '2024csm.r164@svce.edu.in'),
        ('MANCHURI JOSHITHA', '24BFA33165', '2024csm.r165@svce.edu.in'),
        ('MANGAPATI LAKSHMI NARAYANA', '24BFA33166', '2024csm.r166@svce.edu.in'),
        ('MANGAPURAM SARAVANA', '24BFA33167', '2024csm.r167@svce.edu.in'),
        ('MANNARU SRI LEKHA', '24BFA33168', '2024csm.r168@svce.edu.in'),
        ('MANNEPALLI TEJITHA', '24BFA33169', '2024csm.r169@svce.edu.in'),
        ('MANNURU PRAVEEN', '24BFA33170', '2024csm.r170@svce.edu.in'),
        ('MATHANGI MANASA', '24BFA33171', '2024csm.r171@svce.edu.in'),
        ('MATTUGALLA VIVEK', '24BFA33172', '2024csm.r172@svce.edu.in'),
        ('MEENAKSHI HARSHITHA', '24BFA33173', '2024csm.r173@svce.edu.in'),
        ('MODIBOYINA VAMSI KRISHNA', '24BFA33174', '2024csm.r174@svce.edu.in'),
        ('MOGARALA CHETHANAVALLII', '24BFA33175', '2024csm.r175@svce.edu.in'),
        ('MOHANA LEELA GURRAM', '24BFA33176', '2024csm.r176@svce.edu.in'),
        ('MOOND TEJA', '24BFA33177', '2024csm.r177@svce.edu.in'),
        ('MOORTHOTTI SINDHU', '24BFA33178', '2024csm.r178@svce.edu.in'),
        ('MUMMADIREDDY VARI HARSHAVARDAN REDDY', '24BFA33179', '2024csm.r179@svce.edu.in'),
        ('MUNDULURU KIRANMAI', '24BFA33180', '2024csm.r180@svce.edu.in'),
        ('MUPPALA YOGA SREE', '24BFA33181', '2024csm.r181@svce.edu.in'),
        ('N GOWTHAM', '24BFA33182', '2024csm.r182@svce.edu.in'),
        ('N LIKITHA', '24BFA33183', '2024csm.r183@svce.edu.in'),
        ('N PRAVEEN KUMAR', '24BFA33184', '2024csm.r184@svce.edu.in'),
        ('N RAM SAI SRI HARSHA', '24BFA33185', '2024csm.r185@svce.edu.in'),
        ('N VIVEK', '24BFA33186', '2024csm.r186@svce.edu.in'),
        ('NADHIMANDALAM BHAVYA SREE REDDY', '24BFA33187', '2024csm.r187@svce.edu.in'),
        ('NAGALA SAHITHI', '24BFA33188', '2024csm.r188@svce.edu.in'),
        ('NAGAPALLI RAHUL SAI', '24BFA33189', '2024csm.r189@svce.edu.in'),
        ('NAGINENI VARSHA', '24BFA33190', '2024csm.r190@svce.edu.in'),
        ('NAGISETTI SRI MAHIDHAR', '24BFA33191', '2024csm.r191@svce.edu.in'),
        ('NAGURU JAHNAVI', '24BFA33192', '2024csm.r192@svce.edu.in'),
        ('NANDIMANDALAM ASWANI', '24BFA33193', '2024csm.r193@svce.edu.in'),
        ('NARAMALA JEEVAN', '24BFA33194', '2024csm.r194@svce.edu.in'),
        ('NINDRA SRAVYA', '24BFA33195', '2024csm.r195@svce.edu.in'),
        ('NUGATHOTTI VAMSI', '24BFA33196', '2024csm.r196@svce.edu.in'),
        ('NUNNA LAKSHMI PRASANNA', '24BFA33197', '2024csm.r197@svce.edu.in'),
        ('ORINGAM CHARITHA', '24BFA33198', '2024csm.r198@svce.edu.in'),
        ('PAGADALA GANGA BHAVANI', '24BFA33199', '2024csm.r199@svce.edu.in'),
        ('PALLA SAI BHARATH', '24BFA33200', '2024csm.r200@svce.edu.in'),
        ('PALLAVALI HEMA SREE', '24BFA33201', '2024csm.r201@svce.edu.in'),
        ('PALLIPATTU VARSHINI', '24BFA33202', '2024csm.r202@svce.edu.in'),
        ('PANABAKAM REVANTH', '24BFA33203', '2024csm.r203@svce.edu.in'),
        ('PANDRANKI BHANUSRI', '24BFA33204', '2024csm.r204@svce.edu.in'),
        ('PASUPULA GNANESWARI', '24BFA33205', '2024csm.r205@svce.edu.in'),
        ('PASUPULETI VENNELA', '24BFA33206', '2024csm.r206@svce.edu.in'),
        ('PASUPULETI YUVAKUMAR', '24BFA33207', '2024csm.r207@svce.edu.in'),
        ('PATHAN MOHAMMED MAHEER KHAN', '24BFA33208', '2024csm.r208@svce.edu.in'),
        ('PEDDIREDDY LAHARI', '24BFA33209', '2024csm.r209@svce.edu.in'),
        ('PENUBAKU MANIDEEP', '24BFA33210', '2024csm.r210@svce.edu.in'),
        ('PENUGONDA JEEVAN KUMAR', '24BFA33211', '2024csm.r211@svce.edu.in'),
        ('R RITHVIK', '24BFA33212', '2024csm.r212@svce.edu.in'),
        ('S A MUSKAAN', '24BFA33213', '2024csm.r213@svce.edu.in'),
        ('SWARNA PUJITHA', '24BFA33214', '2024csm.r214@svce.edu.in'),
        ('SEVI REDDY THEJESWANI', '24BFA33215', '2024csm.r215@svce.edu.in'),
        ('RATAKONDA JEEVITHA', '24BFA33216', '2024csm.r216@svce.edu.in'),
        ('BELLAMKONDA BABY VIJAYA LAKSHMI', '24BFA33217', '2024csm.r217@svce.edu.in'),
        ('CHIRAPARAJU THRINAYANA', '24BFA33218', '2024csm.r218@svce.edu.in'),
        ('KOTTURU NAGA PRANAVI', '24BFA33219', '2024csm.r219@svce.edu.in'),
        ('OBILI SAI CHARAN REDDY', '24BFA33220', '2024csm.r220@svce.edu.in'),
        ('PERALA GUHA CHARAN REDDY', '24BFA33221', '2024csm.r221@svce.edu.in'),
        ('PERIYAVARAM SUMITH KUMAR REDDY', '24BFA33222', '2024csm.r222@svce.edu.in'),
        ('PERUGU JYOSHNA', '24BFA33223', '2024csm.r223@svce.edu.in'),
        ('PINJARI SAMEERABANU', '24BFA33224', '2024csm.r224@svce.edu.in'),
        ('PODAPATI DIVYA', '24BFA33225', '2024csm.r225@svce.edu.in'),
        ('POGAKULA BHAVIK VIDYANANDAN', '24BFA33226', '2024csm.r226@svce.edu.in'),
        ('POKURI TEJA RAM', '24BFA33227', '2024csm.r227@svce.edu.in'),
        ('POLI JYOTHIRMAI', '24BFA33228', '2024csm.r228@svce.edu.in'),
        ('POLIMERA KAVYASREE REDDY', '24BFA33229', '2024csm.r229@svce.edu.in'),
        ('POLISETTY MOUNIKA', '24BFA33230', '2024csm.r230@svce.edu.in'),
        ('POLURU CHARAN', '24BFA33231', '2024csm.r231@svce.edu.in'),
        ('POOLA THRISHA', '24BFA33232', '2024csm.r232@svce.edu.in'),
        ('POTHAKA CHANDRIKA', '24BFA33233', '2024csm.r233@svce.edu.in'),
        ('PUTTURU SUNEETHA', '24BFA33234', '2024csm.r234@svce.edu.in'),
        ('R KHRITHIKA REDDY', '24BFA33235', '2024csm.r235@svce.edu.in'),
        ('R M JASWANTH', '24BFA33236', '2024csm.r236@svce.edu.in'),
        ('RAMESHBABU KAMINI', '24BFA33237', '2024csm.r237@svce.edu.in'),
        ('RASIKONDA RAKESH VARMA', '24BFA33238', '2024csm.r238@svce.edu.in'),
        ('RAVURI SOWMYA SREE', '24BFA33239', '2024csm.r239@svce.edu.in'),
        ('RAYACHOTY VIJAYA LAKSHMI', '24BFA33240', '2024csm.r240@svce.edu.in'),
        ('RAYADURGAM SAHAIRA BANU', '24BFA33241', '2024csm.r241@svce.edu.in'),
        ('RAYALAPADU UDAYASREE', '24BFA33242', '2024csm.r242@svce.edu.in'),
        ('RAYAVARAPU SOWMYA', '24BFA33243', '2024csm.r243@svce.edu.in'),
        ('REDDIAPPAGARI VARSHINI', '24BFA33244', '2024csm.r244@svce.edu.in'),
        ('REDDYVARI SIRIVALLI', '24BFA33245', '2024csm.r245@svce.edu.in'),
        ('REVANURU PURNIMA', '24BFA33246', '2024csm.r246@svce.edu.in'),
        ('RIYA RANI', '24BFA33247', '2024csm.r247@svce.edu.in'),
        ('ROSANURU GREESHMA', '24BFA33248', '2024csm.r248@svce.edu.in'),
        ('RUPANAGUDI HARINI KAVYA', '24BFA33249', '2024csm.r249@svce.edu.in'),
        ('S ASIF', '24BFA33250', '2024csm.r250@svce.edu.in'),
        ('S G VARDHAN VIKRANTH REDDY', '24BFA33251', '2024csm.r251@svce.edu.in'),
        ('S GOVARDHAN', '24BFA33252', '2024csm.r252@svce.edu.in'),
        ('S MAHESH BABU', '24BFA33253', '2024csm.r253@svce.edu.in'),
        ('SADARI KOTI PRANAVI', '24BFA33254', '2024csm.r254@svce.edu.in'),
        ('SADHU NITHIN KRISHNA', '24BFA33255', '2024csm.r255@svce.edu.in'),
        ('SADU TEJASREE', '24BFA33256', '2024csm.r256@svce.edu.in'),
        ('SAKIRI AKANKSHA', '24BFA33257', '2024csm.r257@svce.edu.in'),
        ('SANA SANJANA', '24BFA33258', '2024csm.r258@svce.edu.in'),
        ('SANAKA HARSHAVARDHAN', '24BFA33259', '2024csm.r259@svce.edu.in'),
        ('SARVABHOTLA SAI NIKILESH', '24BFA33260', '2024csm.r260@svce.edu.in'),
        ('SASHANK KUMAR POLAKALA', '24BFA33261', '2024csm.r261@svce.edu.in'),
        ('SATAMBETI CHANDU', '24BFA33262', '2024csm.r262@svce.edu.in'),
        ('SHAIK ASEEN TAJ', '24BFA33263', '2024csm.r263@svce.edu.in'),
        ('SHAIK ASIF AZEEM', '24BFA33264', '2024csm.r264@svce.edu.in'),
        ('SHAIK CHAN BASHA', '24BFA33265', '2024csm.r265@svce.edu.in'),
        ('SHAIK IMRANHASHMI', '24BFA33266', '2024csm.r266@svce.edu.in'),
        ('SHAIK IRFAN BASHA', '24BFA33267', '2024csm.r267@svce.edu.in'),
        ('SHAIK MOHAMMAD SHARUKH', '24BFA33268', '2024csm.r268@svce.edu.in'),
        ('SHAIK RUMAN ARSAR', '24BFA33269', '2024csm.r269@svce.edu.in'),
        ('SHAIK SHABBER', '24BFA33270', '2024csm.r270@svce.edu.in'),
        ('SHAIK SYED BASHA', '24BFA33271', '2024csm.r271@svce.edu.in'),
        ('SHAIK TASLEEM', '24BFA33272', '2024csm.r272@svce.edu.in'),
        ('SHEIK THAHASEEN', '24BFA33273', '2024csm.r273@svce.edu.in'),
        ('SIDDARTH KALICHETTY', '24BFA33274', '2024csm.r274@svce.edu.in'),
        ('SINGAM HARSHAVARDHAN', '24BFA33275', '2024csm.r275@svce.edu.in'),
        ('SIRIGIREDDY SANKEERTHANA', '24BFA33276', '2024csm.r276@svce.edu.in'),
        ('SIVA PRATHIBHA', '24BFA33277', '2024csm.r277@svce.edu.in'),
        ('SODAM SIVA CHARAN REDDY', '24BFA33278', '2024csm.r278@svce.edu.in'),
        ('SOMISETTY NAGAPAVANEESWARI', '24BFA33279', '2024csm.r279@svce.edu.in'),
        ('SOMPALLI RAMCHARAN', '24BFA33280', '2024csm.r280@svce.edu.in'),
        ('SONTAM NAGA TEJASWINI', '24BFA33281', '2024csm.r281@svce.edu.in'),
        ('SOUTOOR SOMESWARI', '24BFA33282', '2024csm.r282@svce.edu.in'),
        ('SREEKARAM TANUSREE', '24BFA33283', '2024csm.r283@svce.edu.in'),
        ('SREERAM SREEJA', '24BFA33284', '2024csm.r284@svce.edu.in'),
        ('SRIRAM POOJITHA SRI', '24BFA33285', '2024csm.r285@svce.edu.in'),
        ('SUNKESULA MAHAMMAD SHADIK', '24BFA33286', '2024csm.r286@svce.edu.in'),
        ('V PUNITH NAIDU', '24BFA33287', '2024csm.r287@svce.edu.in'),
        ('K VENELA RAJESWARI', '24BFA33288', '2024csm.r288@svce.edu.in'),
        ('KAKI VASUDHA', '24BFA33289', '2024csm.r289@svce.edu.in'),
        ('PODILI SAI SUSHMITHA', '24BFA33290', '2024csm.r290@svce.edu.in'),
        ('SURINENI LIKHITH', '24BFA33291', '2024csm.r291@svce.edu.in'),
        ('TALLURU KEERTHANA', '24BFA33292', '2024csm.r292@svce.edu.in'),
        ('TANGUTURU RUSHIKA', '24BFA33293', '2024csm.r293@svce.edu.in'),
        ('TANIKONDA PAVANA CHAITRA', '24BFA33294', '2024csm.r294@svce.edu.in'),
        ('TAPALA MONIKA', '24BFA33295', '2024csm.r295@svce.edu.in'),
        ('THALLAPAKA JOSHITHA', '24BFA33296', '2024csm.r296@svce.edu.in'),
        ('THALLAPANANI JAHNAVI', '24BFA33297', '2024csm.r297@svce.edu.in'),
        ('THANDLAM SOWMYA', '24BFA33298', '2024csm.r298@svce.edu.in'),
        ('THATIKONDU VENKAT YASWANTH', '24BFA33299', '2024csm.r299@svce.edu.in'),
        ('THENEBANDLA ABHINAY', '24BFA33300', '2024csm.r300@svce.edu.in'),
        ('THENEBANDLA ABHISHEK', '24BFA33301', '2024csm.r301@svce.edu.in'),
        ('TUPAKULA LEELA VARSHITHA', '24BFA33302', '2024csm.r302@svce.edu.in'),
        ('UDAPA SOUMYA', '24BFA33303', '2024csm.r303@svce.edu.in'),
        ('UDATHA GEETHA', '24BFA33304', '2024csm.r304@svce.edu.in'),
        ('UPPALA SANTHOSH', '24BFA33305', '2024csm.r305@svce.edu.in'),
        ('V YASHWANTH KUMAR', '24BFA33306', '2024csm.r306@svce.edu.in'),
        ('VADAMALA BHANU TEJESH', '24BFA33307', '2024csm.r307@svce.edu.in'),
        ('VADIGALA SUSMITHA', '24BFA33308', '2024csm.r308@svce.edu.in'),
        ('VALLATHURU JAYENDRA', '24BFA33309', '2024csm.r309@svce.edu.in'),
        ('VALLEPU BINDU MADHAVI', '24BFA33310', '2024csm.r310@svce.edu.in'),
        ('VALLEPU VARSHITHA', '24BFA33311', '2024csm.r311@svce.edu.in'),
        ('VALLURU GIRISH GOWTHAM REDDY', '24BFA33312', '2024csm.r312@svce.edu.in'),
        ('VALLURU PRANEETH KUMAR', '24BFA33313', '2024csm.r313@svce.edu.in'),
        ('VASI RAGINI', '24BFA33314', '2024csm.r314@svce.edu.in'),
        ('VEDICHARLA ADITHYA VARDHAN', '24BFA33315', '2024csm.r315@svce.edu.in'),
        ('VELURU SAI BHANU PRAKASH', '24BFA33316', '2024csm.r316@svce.edu.in'),
        ('VENKATADRI GOPICHAND', '24BFA33317', '2024csm.r317@svce.edu.in'),
        ('VENNAPUSA VENKATA PRASHANTH REDDY', '24BFA33318', '2024csm.r318@svce.edu.in'),
        ('VEPANJERI MADHUSUDHAN', '24BFA33319', '2024csm.r319@svce.edu.in'),
        ('VICHARAPU CHIRANJEEVI', '24BFA33320', '2024csm.r320@svce.edu.in'),
        ('VIRUPAKSHI BHAVYA SREE', '24BFA33321', '2024csm.r321@svce.edu.in'),
        ('VOOLA GURU PRAVEEN', '24BFA33322', '2024csm.r322@svce.edu.in'),
        ('VUKKISILA RUTHVIK KUMAR', '24BFA33323', '2024csm.r323@svce.edu.in'),
        ('YADDALAPUDI HEMANTH', '24BFA33324', '2024csm.r324@svce.edu.in'),
        ('YALAKALA HEMANTH KUMAR', '24BFA33325', '2024csm.r325@svce.edu.in'),
        ('YARASI MOUNIKA', '24BFA33326', '2024csm.r326@svce.edu.in'),
        ('YEBBILA HEMANTH', '24BFA33327', '2024csm.r327@svce.edu.in'),
        ('YECHAM HARI KRISHNA', '24BFA33328', '2024csm.r328@svce.edu.in'),
        ('K MAHENDRA ADITHYA VARMA', '24BFA33329', '2024csm.r329@svce.edu.in')
    ) AS s(full_name, roll_number, email)
  LOOP
    v_username := lower(v_row.roll_number);

    SELECT u.id INTO v_existing_auth_id
    FROM auth.users u
    WHERE lower(u.email) = lower(v_row.email)
    LIMIT 1;

    SELECT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE lower(p.email) = lower(v_row.email)
         OR upper(coalesce(p.roll_number, '')) = upper(v_row.roll_number)
    ) INTO v_profile_exists;

    IF v_existing_auth_id IS NOT NULL AND v_profile_exists THEN
      UPDATE auth.users
      SET
        encrypted_password = v_pw_hash,
        email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        updated_at = NOW()
      WHERE id = v_existing_auth_id;

      INSERT INTO auth.identities (
        id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
      )
      SELECT
        v_existing_auth_id,
        v_existing_auth_id,
        v_existing_auth_id::text,
        jsonb_build_object(
          'sub', v_existing_auth_id::text,
          'email', lower(v_row.email),
          'email_verified', true,
          'phone_verified', false
        ),
        'email',
        NOW(), NOW(), NOW()
      WHERE NOT EXISTS (
        SELECT 1 FROM auth.identities i
        WHERE i.user_id = v_existing_auth_id AND i.provider = 'email'
      );

      SELECT p.username INTO v_existing_username
      FROM public.profiles p
      WHERE p.id = v_existing_auth_id
      LIMIT 1;

      INSERT INTO tmp_csm_credentials
      VALUES (
        v_row.full_name,
        v_row.roll_number,
        lower(v_row.email),
        COALESCE(v_existing_username, v_username),
        v_temp_password,
        'password_updated'
      );
      CONTINUE;
    END IF;

    IF EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = lower(v_username)) THEN
      v_username := replace(split_part(lower(v_row.email), '@', 1), '.', '_');
    END IF;

    IF v_existing_auth_id IS NOT NULL AND NOT v_profile_exists THEN
      UPDATE auth.users
      SET
        encrypted_password = v_pw_hash,
        email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        updated_at = NOW()
      WHERE id = v_existing_auth_id;

      INSERT INTO auth.identities (
        id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
      )
      SELECT
        v_existing_auth_id,
        v_existing_auth_id,
        v_existing_auth_id::text,
        jsonb_build_object(
          'sub', v_existing_auth_id::text,
          'email', lower(v_row.email),
          'email_verified', true,
          'phone_verified', false
        ),
        'email',
        NOW(), NOW(), NOW()
      WHERE NOT EXISTS (
        SELECT 1 FROM auth.identities i
        WHERE i.user_id = v_existing_auth_id AND i.provider = 'email'
      );

      INSERT INTO public.profiles (
        id, full_name, username, roll_number, email,
        department_code, study_year, graduation_year,
        visibility, open_to_collab, role
      )
      VALUES (
        v_existing_auth_id, v_row.full_name, v_username, v_row.roll_number, lower(v_row.email),
        'CSM', 3, 2028,
        'campus', true, 'student'
      )
      ON CONFLICT DO NOTHING;

      INSERT INTO tmp_csm_credentials
      VALUES (
        v_row.full_name,
        v_row.roll_number,
        lower(v_row.email),
        v_username,
        v_temp_password,
        'profile_linked_and_password_updated'
      );
      CONTINUE;
    END IF;

    IF v_profile_exists THEN
      INSERT INTO tmp_csm_credentials
      VALUES (v_row.full_name, v_row.roll_number, lower(v_row.email), v_username, NULL, 'profile_exists_without_auth_skipped');
      CONTINUE;
    END IF;

    v_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000'::uuid,
      v_user_id,
      'authenticated',
      'authenticated',
      lower(v_row.email),
      v_pw_hash,
      NOW(),
      '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'full_name', v_row.full_name,
        'username', v_username,
        'roll_number', v_row.roll_number,
        'department_code', 'CSM',
        'study_year', 3
      ),
      NOW(),
      NOW()
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    )
    VALUES (
      v_user_id,
      v_user_id,
      v_user_id::text,
      jsonb_build_object(
        'sub', v_user_id::text,
        'email', lower(v_row.email),
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      NOW(), NOW(), NOW()
    );

    INSERT INTO public.profiles (
      id, full_name, username, roll_number, email,
      department_code, study_year, graduation_year,
      visibility, open_to_collab, role
    )
    VALUES (
      v_user_id, v_row.full_name, v_username, v_row.roll_number, lower(v_row.email),
      'CSM', 3, 2028,
      'campus', true, 'student'
    );

    INSERT INTO tmp_csm_credentials
    VALUES (v_row.full_name, v_row.roll_number, lower(v_row.email), v_username, v_temp_password, 'created');
  END LOOP;
END $$;

COMMIT;

SELECT
  full_name,
  roll_number,
  email,
  username,
  temp_password,
  status
FROM tmp_csm_credentials
ORDER BY roll_number;
