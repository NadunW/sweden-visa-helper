// Field names and types of the official PDFs, read from the real forms on 28 Nov 2026:
//  - 241011: https://www.migrationsverket.se/download/18.2cd2e409193b84c506a3624e/1738228006294/241011_Inbjudan_en.pdf
//  - 119031: the English Schengen application form linked from VFS Global Sri Lanka
// Used to build stand-in PDFs for tests when the real forms are not downloaded (see scripts/fetch-forms.sh).
const YN = ['Yes', 'No'];
const NY = ['No', 'Yes'];
const MF = ['Male', 'Female'];
const T = n => ['T', n];
const C = n => ['C', n];
const R = (n, o) => ['R', n, o];

module.exports = {
  f241011: [
    T('Surname of the person who lives in Sweden'), T('First name  of the person who lives in Sweden'),
    T('Date of birth of the person who lives in Sweden'), T('Citizenship of the person who lives in Sweden'),
    T('Address of the person who lives in Sweden'), R('Sex of the person who lives in Sweden', MF),
    T('Daytime telephone number of the person who lives in Sweden'), T('Email address of the person who lives in Sweden'),
    T('Your profession or occupation'), T('Your employer'), T('Other income pension maintenance etc'),
    T('Employed since - the person who lives in Sweden'), T('Annual income'),
    T('Surname Family name of the applicant'), T('First names of the applicant'), T('Previous surnames of the applicant'),
    T('Date of birth of the applicant'), T('Citizenship of the applicant'), R('Sex of the applicant', MF),
    T('Present place of residence of the applicant'), T('Country of the applicant'),
    T('Daytime telephone number of the applicant'), T('Email address of the applicant'),
    T('When and for how long will the applicant be visiting you in Sweden?'), T('What is the purpose of the visit?'),
    T('Where will the applicant be living during the visit?'),
    R('Are any other persons applying for visa at the same time as the applicant?', YN), T('If yes state names and dates of birth'),
    C('The applicant is paying for the upkeep during the visit'), C('Me, I am paying for the upkeep during the visit'),
    C('Another person is paying for the upkeep during the visit'),
    T('If someone, other than you, is paying for upkeep during the visit in Sweden, state his or her name and address here'),
    R('Are you related to the applicant?', YN), T('If yes state in what way'), T('If no how do you know one another'),
    T('How long have you known one another'),
    R('Marital status of the applicant', ['Unmarried', 'Married', 'Engaged', 'Divorced', 'Cohabiting partner', 'Widowed']),
    T('State the name of the applicants husband or wife or partner'),
    T('How does the applicant support him or herself in his or her home country'), T('Profession or occupation'),
    T('Employer'), T('Employed since - the applicant'),
    R('Type of leave from work', ['Holiday', 'Leave of absence', 'Has resigned', 'Other, specity type of leave']),
    T('Specify type of leave from work'),
    R('Type of leave from studies', ['Study break', 'School holidays', 'Other, specify type of leave']),
    T('Specify type of leave from the studies'),
    R('Has the applicant been in Sweden during the last five-year period?', YN), T('If yes state when the applicant was in Sweden'),
    R('Does the applicant have relatives who live in Sweden?', YN),
    T('If yes state name age citizenship and in what way he or she is related to these persons'),
    R('Does the applicant have travel medical insurance for the journey and stay in Sweden?', YN),
    T('Where will he or she travel after visiting Sweden'), T('Has he or she permission to travel into that country'),
    T('Other information'), T('Place and date')
  ],
  f119031: [
    T('1 Surname'), T('2 Surname at birth'), T('3 First names'), T('5 Place of birth'), T('7 Current nationality'),
    T('4 Date of birth'), T('6 Country of birth'), T('7 Nationality at birth'), T('7 Other nationalities'),
    R('9 Civil status', ['Single', 'Married', 'Registered Partnership', 'Separated', 'Divorced', 'Widow(er)', 'Other (please specify)']),
    R('8 Sex', ['Male', 'Female', 'Other']), T('9 Please specify your civil status'),
    T('10 Parental authority, in case of minors legal guardian'), T('11 National identity number'),
    R('12 Type of travel document', ['Ordinary passport', 'Diplomatic passport', 'Service passport', 'Official passport', 'Special passport', 'Other travel document (please specify)']),
    T('12 Please specify type of travel document'), T('13 Number of travel document'), T('14 Date of issue'),
    T('15 Valid until'), T('16 Issued by country'), T('17 Surname of the family member'),
    T('17 First name of the family member'), T('17 Date of birth'), T('17 Nationality'),
    T('17 Number of travel document or ID card'),
    R('18 Family relationship', ['Spouse', 'Child', 'Grandchild', 'Dependent ascendant', 'Regisered Partnership', 'Other (please specify)']),
    T('18 Please sepcify other family relationship'), T('19 Applicants home address and email address'), T('19 Telephone no'),
    R('20 Residence in a country other than the country of current nationality', NY),
    T('20 Number of residence permit or equivalent'), T('20 Residence permit or equivalent is valid until'),
    T('21 Current occupation'), T('22 Employer and employers address and telephone number'),
    ...['Tourism', 'Business', 'Visiting family or friends', 'Cultural', 'Sports', 'Official visit', 'Medical reasons', 'Study', 'Airport transit', 'Other (pleace specify)']
      .map(x => C('23 Purpose(s) of the journey - ' + x)),
    T('23 Pleace specify other purpose of the journey'), T('24 Additional information on purpose of stay'),
    T('25 Member State of main destination'), T('26 Member State of first entry'),
    R('27 Number of entries requested', ['Single entry', 'Two entries', 'Multiple entries']),
    T('27 Intended date of arrival of the first intended stay in the Schengen area'),
    T('27 Intended date of departure from the Schengen area after the first intended stay'),
    R('28 Fingerprints collected previously for the purpose of applying for a Schengen visa', NY),
    T('28 Date fingerprints previously were collected'), T('28 Number of the visa, if known'),
    T('29 Entry permit for the final country of destination issued by'),
    T('29 Entry permit for the final country of destination valid from'),
    T('29 Entry permit for the final country of destination valid until'),
    T('30 Surname and first name of the inviting persons'), T('30 Address and email address of inviting persons'),
    T('30 Telephone no. of inviting persons'), T('31 Name and address of inviting company or organisation'),
    T('31 Surname first name address telephone no and email address of contact person in company or organisation'),
    T('31 Telephone no of company or organisation'),
    C('32 Cost of travelling and living during the applicant’s stay is covered by the applicant himself or herself'),
    C('32 Cost of travelling and living during the applicant’s stay is covered by a sponsor'),
    C('32 Cost is covered by a sponsor referred to in field 31 or 32'),
    C('32 Cost is covered by an other sponsor (please specify)'), T('32 Please specify other sponsor'),
    C('32 Means of support by the applicant - Cash'), C('32 Means of support by the applicant - Travellers cheques'),
    C('32 Means of support by a sponsor - Cash'), C('32 Means of support by the applicant - Credit card'),
    C('32 Means of support by a sponsor - Accommodation provided'),
    C('32 Means of support by the applicant - Prepaid accommodation'),
    C('32 Means of support by a sponsor - All expenses covered during the stay'),
    C('32 Means of support by the applicant - Prepaid transport'), C('32 Means of support by a sponsor - Prepaid transport'),
    C('32 Means of support by the applicant - Other'), T('32 Please specify other means of support by yourself'),
    C('32 Means of support by a sponsor - Other'), T('32 Please specify other means of support by a sponsor'),
    T('33 Surname and first name of the person filling in the application form, if different from the applicant'),
    T('33 Telephone number of the person filling in the application form'),
    T('33 Address and email address of the person filling in the application form'), T('Place and date')
  ]
};
